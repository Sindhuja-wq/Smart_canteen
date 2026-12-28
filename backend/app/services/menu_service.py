import json
from datetime import date, timedelta
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.engagement import Feedback, MenuPoll, PollOption, Vote
from app.models.food import FoodItem
from app.models.menu import MenuItem, WeeklyMenu
from app.models.operations import Inventory, Recipe

DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

# Default realistic South Indian hostel fallback dishes if DB has fewer items
FALLBACK_POOL = {
    "breakfast": [
        ("Idli, Sambar & Coconut Chutney", "veg", None),
        ("Masala Dosa & Tomato Chutney", "veg", None),
        ("Ven Pongal, Medu Vada & Sambar", "veg", None),
        ("Poori & Potato Masala", "veg", None),
        ("Rava Upma & Coconut Chutney", "veg", None),
        ("Appam & Vegetable Stew", "veg", None),
        ("Chole Bhature & Onion Salad", "veg", None),
        ("Set Dosa & Vegetable Kurma", "veg", None),
    ],
    "lunch_veg": [
        ("South Indian Vegetarian Meals (Rice, Sambar, Rasam, Poriyal, Curd)", "veg", None),
        ("Vegetable Biryani & Onion Raita", "veg", None),
        ("Lemon Rice, Potato Fry & Appalam", "veg", None),
        ("Sambar Rice, Beans Poriyal & Curd Rice", "veg", None),
        ("Vegetable Pulao & Paneer Butter Masala", "veg", None),
        ("Tomato Rice, Vegetable Kurma & Curd", "veg", None),
        ("Special Vegetarian Feast (Ghee Rice, Dal Fry, Paneer & Payasam)", "veg", None),
    ],
    "lunch_non_veg": {
        "chicken": [
            ("Chettinad Chicken Curry & Steamed Rice", "non_veg", "chicken"),
            ("Chicken Biryani & Egg Raita", "non_veg", "chicken"),
        ],
        "mutton": [
            ("Mutton Curry & Steamed Rice", "non_veg", "mutton"),
            ("Mutton Biryani & Onion Raita", "non_veg", "mutton"),
        ],
        "fish": [
            ("Meen Kuzhambu (Fish Curry) & Steamed Rice", "non_veg", "fish"),
            ("Tawa Fish Fry, Fish Curry & Rice", "non_veg", "fish"),
        ],
    },
    "snacks": [
        ("Onion Pakoda & Masala Chai", "veg", None),
        ("Samosa & Mint Chutney", "veg", None),
        ("Medu Vada & Filter Coffee", "veg", None),
        ("Veg Cutlet & Ginger Tea", "veg", None),
        ("Sundal & Lemon Juice", "veg", None),
        ("Bajji & Coconut Chutney", "veg", None),
        ("Bread Bajji & Masala Tea", "veg", None),
    ],
    "dinner": [
        ("Chapati & Vegetable Kurma", "veg", None),
        ("Parotta & Salna (Veg Gravy)", "veg", None),
        ("Kothu Idli & Sambar", "veg", None),
        ("Curd Rice, Pickle & Fried Papad", "veg", None),
        ("Chapati, Dal Tadka & Jeera Rice", "veg", None),
        ("Uttapam & Kara Chutney", "veg", None),
        ("Vegetable Fried Rice & Gobi Manchurian", "veg", None),
    ],
}


def _check_ingredient_sufficiency(db: Session, food_item_id: Optional[int]) -> Tuple[bool, List[str]]:
    if not food_item_id:
        return True, []
    recipes = db.query(Recipe).filter(Recipe.food_item_id == food_item_id).all()
    low_warnings: List[str] = []
    sufficient = True
    for r in recipes:
        inv: Inventory | None = r.ingredient
        if inv and inv.available_quantity < r.quantity_per_serving * 50:
            sufficient = False
            low_warnings.append(
                f"Low ingredient stock for {inv.ingredient_name} ({inv.available_quantity} {inv.unit} available)"
            )
    return sufficient, low_warnings


def _get_item_ratings(db: Session) -> Dict[int, float]:
    rows = (
        db.query(Feedback.food_item_id, func.avg(Feedback.overall_rating))
        .filter(Feedback.food_item_id.isnot(None))
        .group_by(Feedback.food_item_id)
        .all()
    )
    return {r[0]: float(r[1]) for r in rows}


def _get_winning_poll_dishes(db: Session) -> Dict[str, List[str]]:
    """Returns approved or highest-voted poll dish labels grouped by meal_session."""
    polls = db.query(MenuPoll).filter(MenuPoll.status.in_(["approved", "active"])).all()
    winners: Dict[str, List[str]] = {}
    for poll in polls:
        if poll.approved_option_id:
            opt = db.query(PollOption).filter(PollOption.id == poll.approved_option_id).first()
            if opt:
                winners.setdefault(poll.meal_session, []).append(opt.option_label)
        else:
            # Find highest voted option if any votes exist
            best = (
                db.query(PollOption, func.count(Vote.id).label("vcount"))
                .outerjoin(Vote, Vote.option_id == PollOption.id)
                .filter(PollOption.poll_id == poll.id)
                .group_by(PollOption.id)
                .order_by(func.count(Vote.id).desc())
                .first()
            )
            if best and best[1] > 0:
                winners.setdefault(poll.meal_session, []).append(best[0].option_label)
    return winners


def generate_weekly_menu(
    db: Session,
    week_start_date: date,
    created_by: int,
    title: Optional[str] = None,
    non_veg_days: Optional[List[int]] = None,
    avoid_repeat_weeks: int = 1,
) -> WeeklyMenu:
    """
    Constraint-based weekly menu rule engine:
    1. Exactly 3 different non-veg days by default (configurable).
    2. Different non-veg dishes across those 3 days.
    3. Includes chicken, mutton, and fish on separate days when available.
    4. Always includes vegetarian alternatives on non-veg days.
    5. Avoids repeating the previous week's complete menu.
    6. Avoids identical main dishes on consecutive days.
    7. Rotates breakfast and dinner dishes.
    8. Considers ingredient availability & student voting/feedback.
    """
    if non_veg_days is None:
        non_veg_days = [1, 3, 5]  # Tuesday, Thursday, Saturday
    non_veg_days = sorted(list(dict.fromkeys([d for d in non_veg_days if 0 <= d <= 6])))

    warnings: List[str] = []
    if len(non_veg_days) != 3:
        warnings.append(f"Configured {len(non_veg_days)} non-veg day(s) instead of standard 3 days.")

    week_end_date = week_start_date + timedelta(days=6)
    menu_title = title or f"Weekly Menu ({week_start_date.strftime('%d %b')} - {week_end_date.strftime('%d %b %Y')})"

    # Gather recent menu history to avoid repetition
    prev_menus = (
        db.query(WeeklyMenu)
        .filter(WeeklyMenu.week_start_date < week_start_date)
        .order_by(WeeklyMenu.week_start_date.desc())
        .limit(avoid_repeat_weeks)
        .all()
    )
    prev_week_dishes_by_day_session: Dict[Tuple[int, str], set] = {}
    prev_week_non_veg_names: set[str] = set()
    for pm in prev_menus:
        for mi in pm.items:
            prev_week_dishes_by_day_session.setdefault((mi.day_of_week, mi.meal_session), set()).add(
                mi.custom_dish_name.lower()
            )
            if mi.food_type == "non_veg":
                prev_week_non_veg_names.add(mi.custom_dish_name.lower())

    ratings = _get_item_ratings(db)
    poll_winners = _get_winning_poll_dishes(db)
    active_items = (
        db.query(FoodItem)
        .filter(FoodItem.is_archived == False, FoodItem.is_available == True)
        .all()
    )

    # Sort helper: prioritize higher ratings, poll winners, and ingredient sufficiency
    def sort_candidates(items: List[FoodItem], session: str) -> List[FoodItem]:
        win_set = {w.lower() for w in poll_winners.get(session, [])}

        def score(it: FoodItem):
            suff, _ = _check_ingredient_sufficiency(db, it.id)
            poll_bonus = 2.0 if it.name.lower() in win_set else 0.0
            rating_score = ratings.get(it.id, 3.8)
            return (1 if suff else 0, poll_bonus + rating_score)

        return sorted(items, key=score, reverse=True)

    breakfast_db = sort_candidates(
        [i for i in active_items if i.meal_session == "breakfast" and i.food_type == "veg"], "breakfast"
    )
    lunch_veg_db = sort_candidates(
        [i for i in active_items if i.meal_session == "lunch" and i.food_type == "veg"], "lunch"
    )
    snacks_db = sort_candidates(
        [i for i in active_items if i.meal_session == "snacks" and i.food_type == "veg"], "snacks"
    )
    dinner_db = sort_candidates(
        [i for i in active_items if i.meal_session == "dinner" and i.food_type == "veg"], "dinner"
    )
    non_veg_db = sort_candidates(
        [i for i in active_items if i.food_type == "non_veg"], "lunch"
    )

    # Select non-veg dishes ensuring chicken, mutton, fish on separate days if 3 days
    proteins_target = ["chicken", "mutton", "fish"]
    used_nv_names: set[str] = set()
    assigned_non_veg: Dict[int, Tuple[Optional[int], str, str]] = {}

    for idx, day in enumerate(non_veg_days):
        target_protein = proteins_target[idx % len(proteins_target)]
        candidates = [
            i for i in non_veg_db
            if i.protein_type == target_protein and i.name.lower() not in used_nv_names
        ]
        # Prefer dishes not used in previous week first
        fresh_candidates = [c for c in candidates if c.name.lower() not in prev_week_non_veg_names]
        chosen = fresh_candidates[0] if fresh_candidates else (candidates[0] if candidates else None)

        if chosen:
            used_nv_names.add(chosen.name.lower())
            _, low_w = _check_ingredient_sufficiency(db, chosen.id)
            warnings.extend(low_w)
            assigned_non_veg[day] = (chosen.id, chosen.name, chosen.protein_type or target_protein)
        else:
            # Fallback from realistic pool
            pool = FALLBACK_POOL["lunch_non_veg"].get(target_protein, [])
            fresh_pool = [p for p in pool if p[0].lower() not in prev_week_non_veg_names and p[0].lower() not in used_nv_names]
            pick = fresh_pool[0] if fresh_pool else pool[0]
            used_nv_names.add(pick[0].lower())
            assigned_non_veg[day] = (None, pick[0], target_protein)
            if not any(i.protein_type == target_protein for i in non_veg_db):
                warnings.append(
                    f"No active {target_protein} item in Food Management; used standard menu dish '{pick[0]}'."
                )

    # Helper to pick non-consecutive, rotated veg dish
    def pick_veg_dish(
        db_pool: List[FoodItem],
        fallback: List[Tuple[str, str, Optional[str]]],
        day: int,
        session: str,
        prev_day_dish: Optional[str],
        used_this_week: List[str],
        offset_seed: int,
    ) -> Tuple[Optional[int], str]:
        prev_same_slot = prev_week_dishes_by_day_session.get((day, session), set())
        # Try DB items first
        for shift in range(len(db_pool)):
            cand = db_pool[(day + offset_seed + shift) % len(db_pool)]
            cname = cand.name.lower()
            if cname != (prev_day_dish or "").lower() and cname not in prev_same_slot and cname not in used_this_week:
                _, low_w = _check_ingredient_sufficiency(db, cand.id)
                warnings.extend(low_w)
                return cand.id, cand.name
        # Relax constraint: allow repeat across week if DB pool is small, but avoid consecutive days
        for shift in range(len(db_pool)):
            cand = db_pool[(day + offset_seed + shift) % len(db_pool)]
            if cand.name.lower() != (prev_day_dish or "").lower():
                return cand.id, cand.name
        # Fallback pool
        for shift in range(len(fallback)):
            cand_name = fallback[(day + offset_seed + shift) % len(fallback)][0]
            if cand_name.lower() != (prev_day_dish or "").lower() and cand_name.lower() not in prev_same_slot:
                return None, cand_name
        return None, fallback[(day + offset_seed) % len(fallback)][0]

    # Offset seed derived from week number so consecutive weeks naturally rotate
    week_num = week_start_date.isocalendar().week

    menu_items: List[MenuItem] = []
    last_breakfast = None
    last_lunch_veg = None
    last_snacks = None
    last_dinner = None
    used_bf: List[str] = []
    used_lv: List[str] = []
    used_sn: List[str] = []
    used_dn: List[str] = []

    if len(breakfast_db) < 4:
        warnings.append("Limited breakfast items in Food Management; supplemented with standard hostel rotation.")
    if len(lunch_veg_db) < 4:
        warnings.append("Limited vegetarian lunch items in Food Management; supplemented with standard hostel rotation.")

    for day in range(7):
        # Breakfast
        bf_id, bf_name = pick_veg_dish(
            breakfast_db, FALLBACK_POOL["breakfast"], day, "breakfast", last_breakfast, used_bf, week_num
        )
        last_breakfast = bf_name
        used_bf.append(bf_name.lower())
        menu_items.append(
            MenuItem(
                day_of_week=day,
                meal_session="breakfast",
                food_item_id=bf_id,
                custom_dish_name=bf_name,
                food_type="veg",
                is_vegetarian_alt=False,
                sort_order=1,
            )
        )

        # Lunch (always veg main or veg alternative; plus non-veg if day in non_veg_days)
        lv_id, lv_name = pick_veg_dish(
            lunch_veg_db, FALLBACK_POOL["lunch_veg"], day, "lunch", last_lunch_veg, used_lv, week_num
        )
        last_lunch_veg = lv_name
        used_lv.append(lv_name.lower())
        is_nv_day = day in assigned_non_veg

        menu_items.append(
            MenuItem(
                day_of_week=day,
                meal_session="lunch",
                food_item_id=lv_id,
                custom_dish_name=lv_name,
                food_type="veg",
                is_vegetarian_alt=is_nv_day,
                sort_order=1,
            )
        )

        if is_nv_day:
            nv_id, nv_name, nv_prot = assigned_non_veg[day]
            menu_items.append(
                MenuItem(
                    day_of_week=day,
                    meal_session="lunch",
                    food_item_id=nv_id,
                    custom_dish_name=nv_name,
                    food_type="non_veg",
                    protein_type=nv_prot,
                    is_vegetarian_alt=False,
                    sort_order=2,
                )
            )

        # Evening Snacks
        sn_id, sn_name = pick_veg_dish(
            snacks_db, FALLBACK_POOL["snacks"], day, "snacks", last_snacks, used_sn, week_num
        )
        last_snacks = sn_name
        used_sn.append(sn_name.lower())
        menu_items.append(
            MenuItem(
                day_of_week=day,
                meal_session="snacks",
                food_item_id=sn_id,
                custom_dish_name=sn_name,
                food_type="veg",
                is_vegetarian_alt=False,
                sort_order=1,
            )
        )

        # Dinner
        dn_id, dn_name = pick_veg_dish(
            dinner_db, FALLBACK_POOL["dinner"], day, "dinner", last_dinner, used_dn, week_num
        )
        last_dinner = dn_name
        used_dn.append(dn_name.lower())
        menu_items.append(
            MenuItem(
                day_of_week=day,
                meal_session="dinner",
                food_item_id=dn_id,
                custom_dish_name=dn_name,
                food_type="veg",
                is_vegetarian_alt=False,
                sort_order=1,
            )
        )

    # Deduplicate warnings
    unique_warnings = list(dict.fromkeys(warnings))

    weekly_menu = WeeklyMenu(
        week_start_date=week_start_date,
        week_end_date=week_end_date,
        title=menu_title,
        status="draft",
        non_veg_days_config=json.dumps(non_veg_days),
        rules_warnings=json.dumps(unique_warnings),
        notes="Generated by FoodBite Constraint-Based Weekly Menu Engine. Pending admin review before publishing.",
        created_by=created_by,
    )
    weekly_menu.items = menu_items
    db.add(weekly_menu)
    db.flush()
    return weekly_menu


def validate_menu_rules(items: List[MenuItem], non_veg_days: List[int]) -> List[str]:
    warnings: List[str] = []
    nv_items = [i for i in items if i.food_type == "non_veg"]
    nv_days_present = sorted({i.day_of_week for i in nv_items})
    if len(nv_days_present) != 3:
        warnings.append(f"Non-veg dishes are scheduled on {len(nv_days_present)} day(s); recommended is exactly 3 days.")

    nv_names = [i.custom_dish_name.strip().lower() for i in nv_items]
    if len(nv_names) != len(set(nv_names)):
        warnings.append("Duplicate non-vegetarian dish detected across the week.")

    proteins = {i.protein_type for i in nv_items if i.protein_type}
    for req_p in ("chicken", "mutton", "fish"):
        if req_p not in proteins:
            warnings.append(f"Missing {req_p} dish in weekly non-vegetarian rotation.")

    # Verify vegetarian alternative exists on every non-veg day & session
    for d in nv_days_present:
        has_veg = any(
            i.day_of_week == d and i.meal_session == "lunch" and i.food_type == "veg"
            for i in items
        )
        if not has_veg:
            warnings.append(f"{DAYS_OF_WEEK[d]} lunch has a non-veg dish without a vegetarian alternative.")

    return warnings
