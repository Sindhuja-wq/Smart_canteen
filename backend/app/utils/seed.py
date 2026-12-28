import json
import secrets
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import DATA_DIR
from app.core.security import hash_password
from app.models.attendance import CalendarEvent, HostelAttendance
from app.models.engagement import Announcement, AppSetting, Feedback, MenuPoll, Notification, PollOption, Vote
from app.models.food import FoodCategory, FoodItem
from app.models.menu import WeeklyMenu
from app.models.operations import FoodWastage, Inventory, Recipe
from app.models.order import CollectionSlot, Order, OrderItem, OrderToken
from app.models.user import HostelBlock, StudentProfile, User
from app.services.demand_service import recalculate_date_all_sessions
from app.services.menu_service import generate_weekly_menu

DEPARTMENTS = ["CSE", "ECE", "EEE", "MECH", "CIVIL", "IT", "AI&DS"]

HOSTEL_FIRST_NAMES = [
    "Aarav", "Karthik", "Priya", "Divya", "Vikram", "Sneha", "Arjun", "Meera", "Rohan", "Ananya",
    "Siddharth", "Kavya", "Pranav", "Nandini", "Harish", "Keerthi", "Deepak", "Swathi", "Surya", "Lakshmi",
    "Nitin", "Pooja", "Manoj", "Shruti", "Varun", "Aishwarya", "Rahul", "Janani", "Kiran", "Bhavana",
    "Sathish", "Monika", "Gokul", "Pavithra", "Vignesh", "Revathi", "Ajay", "Sandhya", "Dinesh", "Gayathri",
    "Balaji", "Nithya", "Naveen", "Ramya", "Ashwin", "Sangeetha", "Suresh", "Preethi", "Yuvaraj", "Deepika",
]

DAY_SCHOLAR_NAMES = [
    "Abhishek Kumar", "Darshini R", "Ezhil M", "Farhan Ahmed", "Gautham S", "Harini V", "Imran Ali",
    "Jeevitha K", "Kamalraj P", "Lavanya T", "Madhan B", "Nivetha G", "Omprakash N", "Pavani D",
    "Raghavendra S", "Shalini C", "Tarun K", "Usha Rani", "Vasanth M", "Yamini P",
]

FOOD_ITEMS_SEED = [
    # Breakfast (slug: breakfast)
    ("breakfast", "Idli & Sambar (3 pcs)", "Soft steamed rice cakes served with aromatic lentil sambar and coconut chutney.", 30.0, 120, "veg", None, "breakfast", "07:30 AM - 09:30 AM", 8, "Rice, Urad Dal, Toor Dal, Coconut, Curry Leaves", "None", True, True, "/images/breakfast-thali.png"),
    ("breakfast", "Masala Dosa", "Crispy fermented rice-lentil crepe stuffed with spiced potato masala and chutneys.", 50.0, 85, "veg", None, "breakfast", "07:30 AM - 09:30 AM", 12, "Rice, Urad Dal, Potato, Onion, Mustard Seeds", "None", True, True, "/images/breakfast-thali.png"),
    ("breakfast", "Ven Pongal & Vada", "Warm ghee-tempered rice and moong dal pongal paired with crispy medu vada.", 45.0, 75, "veg", None, "breakfast", "07:30 AM - 09:30 AM", 10, "Raw Rice, Moong Dal, Ghee, Pepper, Cumin, Cashews", "Dairy, Nuts", False, True, "/images/breakfast-thali.png"),
    ("breakfast", "Poori & Potato Masala", "Fluffy golden whole wheat pooris served with mildly spiced potato curry.", 45.0, 70, "veg", None, "breakfast", "07:30 AM - 09:30 AM", 12, "Wheat Flour, Potato, Onion, Turmeric, Green Chilli", "Gluten", False, True, "/images/breakfast-thali.png"),
    ("breakfast", "Ghee Roast Dosa", "Thin golden crispy dosa roasted in pure ghee, served with three chutneys.", 60.0, 50, "veg", None, "breakfast", "07:30 AM - 09:30 AM", 10, "Dosa Batter, Pure Ghee, Coconut, Roasted Gram", "Dairy", True, False, "/images/breakfast-thali.png"),
    ("breakfast", "Rava Upma & Chutney", "Savory roasted semolina cooked with vegetables, curry leaves, and mustard.", 35.0, 60, "veg", None, "breakfast", "07:30 AM - 09:30 AM", 8, "Semolina, Carrot, Peas, Mustard, Ghee", "Gluten, Dairy", False, True, "/images/breakfast-thali.png"),

    # Lunch (slug: lunch)
    ("lunch", "South Indian Veg Meals", "Traditional full meal with steamed rice, sambar, rasam, poriyal, kootu, curd, and appalam.", 75.0, 150, "veg", None, "lunch", "12:00 PM - 02:30 PM", 10, "Rice, Toor Dal, Tamarind, Seasonal Vegetables, Curd", "Dairy", False, True, "/images/veg-meals.png"),
    ("lunch", "Vegetable Biryani & Raita", "Fragrant basmati rice cooked with garden vegetables, whole spices, and mint.", 80.0, 90, "veg", None, "lunch", "12:00 PM - 02:30 PM", 15, "Basmati Rice, Carrot, Beans, Peas, Mint, Curd", "Dairy", True, True, "/images/veg-meals.png"),
    ("lunch", "Sambar Rice & Potato Fry", "Comforting lentil-vegetable rice served with crispy spiced baby potato roast.", 65.0, 80, "veg", None, "lunch", "12:00 PM - 02:30 PM", 10, "Rice, Toor Dal, Drumstick, Potato, Ghee", "Dairy", False, True, "/images/veg-meals.png"),
    ("lunch", "Lemon Rice & Veg Kurma", "Zesty tempered lemon rice paired with creamy mixed vegetable kurma.", 60.0, 75, "veg", None, "lunch", "12:00 PM - 02:30 PM", 10, "Rice, Lemon, Peanuts, Coconut, Vegetables", "Peanuts", False, True, "/images/veg-meals.png"),
    ("lunch", "Curd Rice & Mango Pickle", "Cooling seasoned yogurt rice topped with pomegranate, curry leaves, and pickle.", 50.0, 95, "veg", None, "lunch", "12:00 PM - 02:30 PM", 5, "Rice, Fresh Curd, Milk, Curry Leaves, Mustard", "Dairy", False, True, "/images/veg-meals.png"),
    ("lunch", "Tomato Rice & Appalam", "Tangy South Indian spiced tomato pulao served with crispy papad and raita.", 60.0, 70, "veg", None, "lunch", "12:00 PM - 02:30 PM", 10, "Rice, Tomato, Onion, Garam Masala, Papad", "None", False, True, "/images/veg-meals.png"),
    ("lunch", "Chettinad Chicken Curry & Rice", "Authentic spicy Chettinad pepper chicken curry served with steamed rice.", 135.0, 65, "non_veg", "chicken", "lunch", "12:00 PM - 02:30 PM", 15, "Chicken, Black Pepper, Fennel, Coconut, Steamed Rice", "None", True, True, "/images/nonveg-feast.png"),
    ("lunch", "Chicken Biryani & Egg Raita", "Slow-cooked seeraga samba chicken biryani served with boiled egg and onion raita.", 150.0, 80, "non_veg", "chicken", "lunch", "12:00 PM - 02:30 PM", 15, "Seeraga Samba Rice, Chicken, Spices, Egg, Curd", "Egg, Dairy", True, False, "/images/nonveg-feast.png"),
    ("lunch", "Mutton Curry & Steamed Rice", "Tender slow-simmered South Indian mutton masala served with hot steamed rice.", 175.0, 45, "non_veg", "mutton", "lunch", "12:00 PM - 02:30 PM", 18, "Mutton, Shallots, Tomato, Coriander, Rice", "None", True, True, "/images/nonveg-feast.png"),
    ("lunch", "Mutton Biryani", "Rich aromatic mutton biryani cooked with freshly ground spices and saffron.", 185.0, 40, "non_veg", "mutton", "lunch", "12:00 PM - 02:30 PM", 18, "Basmati Rice, Mutton, Mint, Ghee, Cashews", "Dairy, Nuts", True, False, "/images/nonveg-feast.png"),
    ("lunch", "Meen Kuzhambu (Fish Curry) & Rice", "Coastal style tangy tamarind fish curry served with steamed rice and poriyal.", 140.0, 50, "non_veg", "fish", "lunch", "12:00 PM - 02:30 PM", 15, "Seer Fish, Tamarind, Fenugreek, Garlic, Rice", "Fish", True, True, "/images/nonveg-feast.png"),
    ("lunch", "Tawa Fish Fry & Curry Rice", "Crispy spiced tawa-seared fish fillet with fish curry and steamed rice.", 155.0, 40, "non_veg", "fish", "lunch", "12:00 PM - 02:30 PM", 15, "Fish Fillet, Chilli Powder, Turmeric, Curry Leaves", "Fish", False, False, "/images/nonveg-feast.png"),
    ("lunch", "Egg Masala & Jeera Rice", "Two boiled eggs simmered in rich onion-tomato gravy with fragrant jeera rice.", 90.0, 60, "egg", "egg", "lunch", "12:00 PM - 02:30 PM", 12, "Eggs, Rice, Cumin, Onion, Tomato", "Egg", False, False, "/images/nonveg-feast.png"),

    # Evening Snacks (slug: evening-snacks)
    ("evening-snacks", "Crispy Punjabi Samosa (2 pcs)", "Golden flaky pastry stuffed with spiced potatoes and green peas, with mint chutney.", 25.0, 110, "veg", None, "snacks", "04:00 PM - 06:00 PM", 6, "Flour, Potato, Green Peas, Cumin, Coriander", "Gluten", False, True, "/images/snacks-coffee.png"),
    ("evening-snacks", "Onion Pakoda", "Crunchy spiced gram-flour onion fritters fried fresh for evening break.", 25.0, 90, "veg", None, "snacks", "04:00 PM - 06:00 PM", 6, "Onion, Besan Flour, Rice Flour, Curry Leaves", "None", False, True, "/images/snacks-coffee.png"),
    ("evening-snacks", "Medu Vada (2 pcs)", "Crispy golden urad dal donuts served with fresh coconut chutney.", 30.0, 85, "veg", None, "snacks", "04:00 PM - 06:00 PM", 8, "Urad Dal, Black Pepper, Onion, Ginger", "None", False, True, "/images/snacks-coffee.png"),
    ("evening-snacks", "Paneer Veg Cutlet (2 pcs)", "Herb-crusted paneer and vegetable patties served with tangy tomato sauce.", 40.0, 55, "veg", None, "snacks", "04:00 PM - 06:00 PM", 10, "Paneer, Potato, Carrot, Breadcrumbs", "Dairy, Gluten", True, False, "/images/snacks-coffee.png"),

    # Dinner (slug: dinner)
    ("dinner", "Chapati & Veg Kurma (3 pcs)", "Soft whole wheat chapatis served with rich coconut-cashew vegetable kurma.", 55.0, 110, "veg", None, "dinner", "07:30 PM - 09:30 PM", 12, "Whole Wheat, Mixed Vegetables, Coconut, Cashews", "Gluten, Nuts", False, True, "/images/veg-meals.png"),
    ("dinner", "Madurai Parotta & Veg Salna", "Flaky layered parottas served with spicy aromatic Madurai-style salna.", 65.0, 90, "veg", None, "dinner", "07:30 PM - 09:30 PM", 12, "Refined Flour, Oil, Fennel, Spices, Tomato", "Gluten", True, True, "/images/veg-meals.png"),
    ("dinner", "Kothu Idli & Sambar", "Tawa-tossed shredded idlis sautéed with onions, curry leaves, and podi spices.", 55.0, 65, "veg", None, "dinner", "07:30 PM - 09:30 PM", 10, "Idli, Onion, Tomato, Idli Podi, Gingelly Oil", "Sesame", False, True, "/images/breakfast-thali.png"),
    ("dinner", "Veg Fried Rice & Gobi Manchurian", "Indo-Chinese wok-tossed vegetable fried rice paired with crispy cauliflower.", 95.0, 60, "veg", None, "dinner", "07:30 PM - 09:30 PM", 15, "Rice, Cabbage, Carrot, Cauliflower, Soy Sauce", "Soy, Gluten", True, False, "/images/veg-meals.png"),
    ("dinner", "Chicken Kothu Parotta", "Street-style minced parotta tossed with spiced chicken salna, egg, and curry leaves.", 130.0, 45, "non_veg", "chicken", "dinner", "07:30 PM - 09:30 PM", 15, "Parotta, Chicken, Egg, Onion, Pepper", "Gluten, Egg", True, False, "/images/nonveg-feast.png"),

    # Beverages (slug: beverages)
    ("beverages", "Madras Filter Coffee", "Authentic decoction filter coffee frothed in traditional brass tumbler.", 20.0, 150, "veg", None, "all_day", "07:30 AM - 08:30 PM", 4, "Roasted Coffee Powder, Chicory, Fresh Milk, Sugar", "Dairy", False, False, "/images/snacks-coffee.png"),
    ("beverages", "Masala Chai", "Hot spiced Indian tea brewed with ginger, cardamom, and fresh milk.", 15.0, 180, "veg", None, "all_day", "07:30 AM - 08:30 PM", 4, "Tea Leaves, Ginger, Cardamom, Milk, Sugar", "Dairy", False, True, "/images/snacks-coffee.png"),
    ("beverages", "Chilled Rose Milk", "Refreshing cold milk infused with fragrant rose syrup and sabja seeds.", 35.0, 80, "veg", None, "all_day", "10:00 AM - 07:00 PM", 3, "Chilled Milk, Rose Syrup, Basil Seeds", "Dairy", False, False, "/images/snacks-coffee.png"),

    # Desserts (slug: desserts)
    ("desserts", "Warm Gulab Jamun (2 pcs)", "Soft khoya dumplings soaked in warm cardamom-saffron sugar syrup.", 35.0, 75, "veg", None, "all_day", "12:00 PM - 09:00 PM", 5, "Khoya, Sugar, Cardamom, Rose Water, Ghee", "Dairy, Gluten", False, False, "/images/veg-meals.png"),
    ("desserts", "Semiya Payasam", "Creamy roasted vermicelli kheer simmered with milk, ghee-fried cashews, and raisins.", 40.0, 60, "veg", None, "all_day", "12:00 PM - 09:00 PM", 6, "Vermicelli, Milk, Sugar, Cashews, Raisins, Ghee", "Dairy, Nuts", False, False, "/images/veg-meals.png"),

    # Special Dishes (slug: special-dishes)
    ("special-dishes", "Paneer Butter Masala & Butter Naan", "Velvety tomato-cashew paneer curry served with two soft butter naans.", 125.0, 50, "veg", None, "all_day", "12:00 PM - 09:00 PM", 15, "Paneer, Tomato, Cream, Butter, Wheat Flour", "Dairy, Gluten, Nuts", True, False, "/images/veg-meals.png"),
    ("special-dishes", "Special Campus Feast Thali", "Chef's special festive combo with pulao, paneer gravy, dal makhani, starter, and dessert.", 145.0, 35, "veg", None, "lunch", "12:00 PM - 02:30 PM", 15, "Basmati Rice, Paneer, Lentils, Sweet, Raita", "Dairy, Nuts", True, False, "/images/veg-meals.png"),
]


def seed_base_catalog(db: Session) -> dict:
    """Ensure essential reference data (settings, blocks, food catalog, slots) exists without any fake operational records."""
    created_items = 0
    if db.query(AppSetting).count() == 0:
        default_settings = [
            ("default_contingency_percent", "5.0", "Default food preparation contingency buffer percentage"),
            ("non_veg_days", "[1, 3, 5]", "Default non-veg weekdays (0=Mon..6=Sun)"),
            ("canteen_name", "FoodBite Campus Dining", "Campus dining facility name"),
            ("mess_cutoff_hours", "4", "Hours before meal cutoff"),
        ]
        for k, v, desc in default_settings:
            db.add(AppSetting(key=k, value=v, description=desc))

    if db.query(HostelBlock).count() == 0:
        blocks_data = [
            ("Block A - Cauvery", "BLK-A", 80, "Mr. R. Balasubramanian", "First & Second Year Boys Hostel"),
            ("Block B - Vaigai", "BLK-B", 75, "Mrs. K. Meenakshi", "Girls Hostel Wing 1"),
            ("Block C - Bhavani", "BLK-C", 85, "Mr. S. Murugan", "Senior Boys Hostel"),
            ("Block D - Yamuna", "BLK-D", 70, "Mrs. P. Selvi", "Girls Hostel Wing 2"),
        ]
        for name, code, rooms, warden, desc in blocks_data:
            db.add(HostelBlock(name=name, code=code, total_rooms=rooms, warden_name=warden, description=desc))

    if db.query(FoodCategory).count() == 0:
        cats_data = [
            ("Breakfast", "breakfast", "Morning South Indian classics", "07:30 AM - 09:30 AM", 1),
            ("Lunch", "lunch", "Wholesome midday meals and biryanis", "12:00 PM - 02:30 PM", 2),
            ("Evening Snacks", "evening-snacks", "Fresh tea-time snacks and savories", "04:00 PM - 06:00 PM", 3),
            ("Dinner", "dinner", "Light and comforting evening meals", "07:30 PM - 09:30 PM", 4),
            ("Beverages", "beverages", "Filter coffee, masala chai, and coolers", "07:30 AM - 08:30 PM", 5),
            ("Desserts", "desserts", "Traditional sweets and payasam", "12:00 PM - 09:00 PM", 6),
            ("Special Dishes", "special-dishes", "Chef specials and campus favorites", "12:00 PM - 09:00 PM", 7),
        ]
        for name, slug, desc, timing, order in cats_data:
            db.add(FoodCategory(name=name, slug=slug, description=desc, meal_timing=timing, display_order=order))
    db.flush()

    if db.query(FoodItem).count() == 0:
        cat_map = {c.slug: c for c in db.query(FoodCategory).all()}
        for row in FOOD_ITEMS_SEED:
            (cat_slug, name, desc, price, stock, ftype, prot, session, timing, prep, ing, allerg, spec, mess, img) = row
            db.add(
                FoodItem(
                    category_id=cat_map[cat_slug].id,
                    name=name,
                    description=desc,
                    price=price,
                    stock_quantity=stock,
                    is_available=True,
                    food_type=ftype,
                    protein_type=prot,
                    meal_session=session,
                    meal_timing=timing,
                    preparation_time_mins=prep,
                    ingredients=ing,
                    allergens=allerg,
                    image_url=img,
                    is_special=spec,
                    is_mess_included=mess,
                    is_demo=False,
                )
            )
            created_items += 1

    if db.query(CollectionSlot).count() == 0:
        slots_data = [
            ("08:00 AM - 08:20 AM", "08:00", "08:20", "breakfast", 50),
            ("08:20 AM - 08:40 AM", "08:20", "08:40", "breakfast", 50),
            ("12:15 PM - 12:30 PM", "12:15", "12:30", "lunch", 60),
            ("12:30 PM - 12:45 PM", "12:30", "12:45", "lunch", 60),
            ("12:45 PM - 01:00 PM", "12:45", "01:00", "lunch", 60),
            ("04:15 PM - 04:30 PM", "16:15", "16:30", "snacks", 50),
            ("07:45 PM - 08:00 PM", "19:45", "20:00", "dinner", 50),
            ("08:00 PM - 08:20 PM", "20:00", "20:20", "dinner", 50),
        ]
        for label, st, et, ms, cap in slots_data:
            db.add(CollectionSlot(label=label, start_time=st, end_time=et, meal_session=ms, max_capacity=cap))

    db.commit()
    return {"status": "base_catalog_ready", "food_items_added": created_items}


def _generate_demo_passwords() -> tuple[str, str]:
    """Generate secure local dev demo passwords or reuse existing stored dev file."""
    cred_file = DATA_DIR / "demo_credentials.txt"
    if cred_file.exists():
        lines = cred_file.read_text(encoding="utf-8").splitlines()
        admin_pw = next((l.split("=", 1)[1].strip() for l in lines if l.startswith("ADMIN_PASSWORD=")), None)
        student_pw = next((l.split("=", 1)[1].strip() for l in lines if l.startswith("STUDENT_PASSWORD=")), None)
        if admin_pw and student_pw:
            return admin_pw, student_pw

    admin_pw = f"AdminIQ#{secrets.token_hex(4)}"
    student_pw = f"Campus#{secrets.token_hex(4)}"
    cred_content = (
        "# Local FoodBite Development Demo Credentials (gitignored - never commit!)\n"
        "ADMIN_EMAIL=admin@foodbite.edu\n"
        f"ADMIN_PASSWORD={admin_pw}\n"
        "STUDENT_EMAIL=aarav.student@srishakthi.ac.in\n"
        f"STUDENT_PASSWORD={student_pw}\n"
    )
    cred_file.write_text(cred_content, encoding="utf-8")
    return admin_pw, student_pw


def seed_database(db: Session) -> dict:
    # Check if already seeded
    existing_admin = db.query(User).filter(User.email == "admin@foodbite.edu").first()
    admin_pw, student_pw = _generate_demo_passwords()
    if existing_admin:
        return {
            "status": "already_seeded",
            "admin_email": "admin@foodbite.edu",
            "admin_password": admin_pw,
            "student_email": "aarav.student@srishakthi.ac.in",
            "student_password": student_pw,
        }

    today = date.today()

    # 1. Settings
    default_settings = [
        ("default_contingency_percent", "5.0", "Default food preparation contingency buffer percentage"),
        ("non_veg_days", "[1, 3, 5]", "Default non-veg weekdays (0=Mon..6=Sun)"),
        ("canteen_name", "FoodBite Campus Dining", "Campus dining facility name"),
        ("mess_cutoff_hours", "4", "Hours before meal cutoff"),
    ]
    for k, v, desc in default_settings:
        db.add(AppSetting(key=k, value=v, description=desc))

    # 2. Admin account (not publicly registrable)
    admin_user = User(
        email="admin@foodbite.edu",
        password_hash=hash_password(admin_pw),
        full_name="Dr. Sundararajan (Canteen Manager)",
        role="admin",
        is_active=True,
        is_demo=True,
    )
    db.add(admin_user)
    db.flush()

    # 3. Hostel Blocks
    blocks_data = [
        ("Block A - Cauvery", "BLK-A", 80, "Mr. R. Balasubramanian", "First & Second Year Boys Hostel"),
        ("Block B - Vaigai", "BLK-B", 75, "Mrs. K. Meenakshi", "Girls Hostel Wing 1"),
        ("Block C - Bhavani", "BLK-C", 85, "Mr. S. Murugan", "Senior Boys Hostel"),
        ("Block D - Yamuna", "BLK-D", 70, "Mrs. P. Selvi", "Girls Hostel Wing 2"),
    ]
    blocks = []
    for name, code, rooms, warden, desc in blocks_data:
        b = HostelBlock(name=name, code=code, total_rooms=rooms, warden_name=warden, description=desc)
        db.add(b)
        blocks.append(b)
    db.flush()

    # 4. 50 Hostel Students + 20 Day Scholars
    hostel_profiles: list[StudentProfile] = []
    for idx, fname in enumerate(HOSTEL_FIRST_NAMES):
        email = "aarav.student@srishakthi.ac.in" if idx == 0 else f"{fname.lower()}.{idx + 1}@srishakthi.ac.in"
        full_n = f"{fname} {'R' if idx % 2 == 0 else 'S'}"
        u = User(
            email=email,
            password_hash=hash_password(student_pw),
            full_name=full_n,
            role="student",
            is_active=True,
            is_demo=True,
        )
        db.add(u)
        db.flush()
        block = blocks[idx % len(blocks)]
        diet = "non_veg" if idx % 5 in (1, 3) else "veg"
        sp = StudentProfile(
            user_id=u.id,
            full_name=full_n,
            official_email=email,
            register_number=f"22CSH{101 + idx:03d}",
            department=DEPARTMENTS[idx % len(DEPARTMENTS)],
            year=(idx % 4) + 1,
            section="A" if idx % 2 == 0 else "B",
            student_type="hostel",
            hostel_block_id=block.id,
            room_number=f"{(idx % 3) + 1}{(idx % 20) + 1:02d}",
            dietary_preference=diet,
            is_food_enrolled=True,
            required_meal_sessions='["breakfast","lunch","snacks","dinner"]',
            account_link_status="verified",
            phone=f"98765{10000 + idx:05d}",
            is_demo=True,
        )
        db.add(sp)
        hostel_profiles.append(sp)

    day_profiles: list[StudentProfile] = []
    for idx, full_name in enumerate(DAY_SCHOLAR_NAMES):
        slug = full_name.split()[0].lower()
        ds_email = f"{slug}.ds{idx + 1}@srishakthi.ac.in"
        u = User(
            email=ds_email,
            password_hash=hash_password(student_pw),
            full_name=full_name,
            role="student",
            is_active=True,
            is_demo=True,
        )
        db.add(u)
        db.flush()
        diet = "non_veg" if idx % 3 == 0 else "veg"
        sp = StudentProfile(
            user_id=u.id,
            full_name=full_name,
            official_email=ds_email,
            register_number=f"22CSD{201 + idx:03d}",
            department=DEPARTMENTS[idx % len(DEPARTMENTS)],
            year=(idx % 4) + 1,
            section="A" if idx % 2 == 0 else "B",
            student_type="day_scholar",
            hostel_block_id=None,
            room_number=None,
            dietary_preference=diet,
            is_food_enrolled=True,
            required_meal_sessions='["lunch"]',
            account_link_status="verified",
            phone=f"98400{20000 + idx:05d}",
            is_demo=True,
        )
        db.add(sp)
        day_profiles.append(sp)
    db.flush()

    # 5. Food Categories & 35 Food Items
    cats_data = [
        ("Breakfast", "breakfast", "Morning South Indian classics", "07:30 AM - 09:30 AM", 1),
        ("Lunch", "lunch", "Wholesome midday meals and biryanis", "12:00 PM - 02:30 PM", 2),
        ("Evening Snacks", "evening-snacks", "Fresh tea-time snacks and savories", "04:00 PM - 06:00 PM", 3),
        ("Dinner", "dinner", "Light and comforting evening meals", "07:30 PM - 09:30 PM", 4),
        ("Beverages", "beverages", "Filter coffee, masala chai, and coolers", "07:30 AM - 08:30 PM", 5),
        ("Desserts", "desserts", "Traditional sweets and payasam", "12:00 PM - 09:00 PM", 6),
        ("Special Dishes", "special-dishes", "Chef specials and campus favorites", "12:00 PM - 09:00 PM", 7),
    ]
    cat_map: dict[str, FoodCategory] = {}
    for name, slug, desc, timing, order in cats_data:
        c = FoodCategory(name=name, slug=slug, description=desc, meal_timing=timing, display_order=order)
        db.add(c)
        cat_map[slug] = c
    db.flush()

    food_items: list[FoodItem] = []
    for row in FOOD_ITEMS_SEED:
        (cat_slug, name, desc, price, stock, ftype, prot, session, timing, prep, ing, allerg, spec, mess, img) = row
        fi = FoodItem(
            category_id=cat_map[cat_slug].id,
            name=name,
            description=desc,
            price=price,
            stock_quantity=stock,
            is_available=True,
            food_type=ftype,
            protein_type=prot,
            meal_session=session,
            meal_timing=timing,
            preparation_time_mins=prep,
            ingredients=ing,
            allergens=allerg,
            image_url=img,
            is_special=spec,
            is_mess_included=mess,
            is_demo=True,
        )
        db.add(fi)
        food_items.append(fi)
    db.flush()

    # 6. Inventory & Recipes
    inventory_seed = [
        ("Ponni Raw Rice", 180.0, "kg", 40.0, 58.0, today - timedelta(days=3), today + timedelta(days=90), "Kaveri Agro Traders"),
        ("Basmati Rice", 65.0, "kg", 20.0, 110.0, today - timedelta(days=5), today + timedelta(days=120), "Royal Grain Supplies"),
        ("Toor Dal", 48.0, "kg", 15.0, 145.0, today - timedelta(days=4), today + timedelta(days=90), "Kaveri Agro Traders"),
        ("Urad Dal", 32.0, "kg", 10.0, 138.0, today - timedelta(days=6), today + timedelta(days=80), "Kaveri Agro Traders"),
        ("Fresh Chicken", 18.0, "kg", 20.0, 230.0, today, today + timedelta(days=2), "Coimbatore Poultry Farm"),  # Low stock + expiring soon!
        ("Fresh Mutton", 12.0, "kg", 10.0, 740.0, today, today + timedelta(days=2), "Madurai Meats Co."),
        ("Seer Fish Fillet", 14.0, "kg", 8.0, 520.0, today, today + timedelta(days=2), "Rameswaram Coastal Catch"),
        ("Paneer (Fresh)", 9.0, "kg", 10.0, 380.0, today - timedelta(days=1), today + timedelta(days=4), "Aavin Dairy"),  # Low stock!
        ("Fresh Milk", 45.0, "L", 25.0, 54.0, today, today + timedelta(days=2), "Aavin Dairy"),
        ("Curd / Yogurt", 30.0, "kg", 15.0, 68.0, today, today + timedelta(days=3), "Aavin Dairy"),
        ("Cooking Oil (Sunflower)", 55.0, "L", 20.0, 135.0, today - timedelta(days=7), today + timedelta(days=150), "Sri Lakshmi Oils"),
        ("Onions", 75.0, "kg", 25.0, 38.0, today - timedelta(days=2), today + timedelta(days=14), "Erode Farm Market"),
        ("Tomatoes", 40.0, "kg", 18.0, 42.0, today - timedelta(days=1), today + timedelta(days=5), "Erode Farm Market"),
        ("Potatoes", 60.0, "kg", 20.0, 34.0, today - timedelta(days=3), today + timedelta(days=20), "Erode Farm Market"),
        ("Coffee Decoction Powder", 4.5, "kg", 6.0, 460.0, today - timedelta(days=10), today + timedelta(days=60), "Coorg Roasters"),  # Low stock!
    ]
    inv_map: dict[str, Inventory] = {}
    for iname, qty, unit, thresh, cost, lpd, exp, sup in inventory_seed:
        inv = Inventory(
            ingredient_name=iname,
            available_quantity=qty,
            unit=unit,
            min_threshold=thresh,
            purchase_cost_per_unit=cost,
            last_purchase_date=lpd,
            expiry_date=exp,
            supplier_name=sup,
        )
        db.add(inv)
        inv_map[iname] = inv
    db.flush()

    # Link sample recipes
    by_name = {f.name: f for f in food_items}
    recipe_links = [
        ("South Indian Veg Meals", "Ponni Raw Rice", 0.18, "kg"),
        ("South Indian Veg Meals", "Toor Dal", 0.05, "kg"),
        ("Chicken Biryani & Egg Raita", "Basmati Rice", 0.16, "kg"),
        ("Chicken Biryani & Egg Raita", "Fresh Chicken", 0.18, "kg"),
        ("Chettinad Chicken Curry & Rice", "Fresh Chicken", 0.16, "kg"),
        ("Mutton Curry & Steamed Rice", "Fresh Mutton", 0.15, "kg"),
        ("Meen Kuzhambu (Fish Curry) & Rice", "Seer Fish Fillet", 0.14, "kg"),
        ("Paneer Butter Masala & Butter Naan", "Paneer (Fresh)", 0.14, "kg"),
        ("Madras Filter Coffee", "Fresh Milk", 0.15, "L"),
        ("Madras Filter Coffee", "Coffee Decoction Powder", 0.02, "kg"),
    ]
    for fname, iname, qps, unit in recipe_links:
        if fname in by_name and iname in inv_map:
            db.add(Recipe(food_item_id=by_name[fname].id, inventory_id=inv_map[iname].id, quantity_per_serving=qps, unit=unit))

    # 7. Collection Slots
    slots_data = [
        ("08:00 AM - 08:20 AM", "08:00", "08:20", "breakfast", 50),
        ("08:20 AM - 08:40 AM", "08:20", "08:40", "breakfast", 50),
        ("12:15 PM - 12:30 PM", "12:15", "12:30", "lunch", 60),
        ("12:30 PM - 12:45 PM", "12:30", "12:45", "lunch", 60),
        ("12:45 PM - 01:00 PM", "12:45", "01:00", "lunch", 60),
        ("04:15 PM - 04:30 PM", "16:15", "16:30", "snacks", 50),
        ("07:45 PM - 08:00 PM", "19:45", "20:00", "dinner", 50),
        ("08:00 PM - 08:20 PM", "20:00", "20:20", "dinner", 50),
    ]
    slots: list[CollectionSlot] = []
    for label, st, et, ms, cap in slots_data:
        sl = CollectionSlot(label=label, start_time=st, end_time=et, meal_session=ms, max_capacity=cap)
        db.add(sl)
        slots.append(sl)
    db.flush()

    # 8. Attendance records for past 4 days + today (only Present/Absent/not_marked)
    for d_offset in range(4, -1, -1):
        target_d = today - timedelta(days=d_offset)
        for idx, sp in enumerate(hostel_profiles):
            if d_offset == 0 and idx >= 45:
                status = "not_marked"
            elif idx % 10 == 9 or idx % 15 == 14:
                status = "absent"
            else:
                status = "present"
            db.add(
                HostelAttendance(
                    student_id=sp.id,
                    attendance_date=target_d,
                    status=status,
                    marked_by=admin_user.id,
                    is_demo=True,
                )
            )

    # 9. Two Different Weekly Menu Schedules (Previous Week + Current Week Published)
    current_monday = today - timedelta(days=today.weekday())
    prev_monday = current_monday - timedelta(days=7)

    prev_menu = generate_weekly_menu(
        db,
        week_start_date=prev_monday,
        created_by=admin_user.id,
        title=f"Previous Week Menu ({prev_monday.strftime('%d %b')})",
        non_veg_days=[1, 3, 5],
    )
    prev_menu.status = "archived"
    prev_menu.published_at = datetime.now(timezone.utc) - timedelta(days=8)

    curr_menu = generate_weekly_menu(
        db,
        week_start_date=current_monday,
        created_by=admin_user.id,
        title=f"Current Campus Menu ({current_monday.strftime('%d %b')})",
        non_veg_days=[1, 3, 5],
    )
    curr_menu.status = "published"
    curr_menu.published_at = datetime.now(timezone.utc) - timedelta(days=1)

    # 11. Sample Orders across all statuses + past days for charts
    sample_order_specs = [
        (day_profiles[0], slots[2], today, "collected", "paid", [("Chicken Biryani & Egg Raita", 1), ("Madras Filter Coffee", 1)], 10),
        (day_profiles[1], slots[3], today, "ready", "paid", [("South Indian Veg Meals", 1), ("Warm Gulab Jamun (2 pcs)", 1)], 12),
        (day_profiles[2], slots[3], today, "preparing", "unpaid", [("Paneer Butter Masala & Butter Naan", 1)], 14),
        (hostel_profiles[0], slots[4], today, "accepted", "unpaid", [("Chicken Biryani & Egg Raita", 1), ("Chilled Rose Milk", 1)], 15),
        (day_profiles[3], slots[4], today, "pending", "unpaid", [("Vegetable Biryani & Raita", 2), ("Masala Chai", 2)], 18),
        (hostel_profiles[4], slots[5], today, "pending", "unpaid", [("Crispy Punjabi Samosa (2 pcs)", 2), ("Madras Filter Coffee", 1)], 12),
        (day_profiles[4], slots[2], today - timedelta(days=1), "collected", "paid", [("Mutton Biryani", 1)], 15),
        (day_profiles[5], slots[3], today - timedelta(days=1), "collected", "paid", [("South Indian Veg Meals", 2)], 12),
        (day_profiles[6], slots[2], today - timedelta(days=2), "collected", "paid", [("Masala Dosa", 2), ("Madras Filter Coffee", 2)], 10),
        (day_profiles[7], slots[3], today - timedelta(days=3), "collected", "paid", [("Chettinad Chicken Curry & Rice", 2)], 14),
    ]
    created_orders: list[Order] = []
    for idx, (stu, sl, odate, st, pay_st, item_pairs, wait_m) in enumerate(sample_order_specs):
        total = 0.0
        order_items = []
        for fname, qty in item_pairs:
            fi = by_name[fname]
            sub = round(fi.price * qty, 2)
            total += sub
            order_items.append(
                OrderItem(
                    food_item_id=fi.id,
                    food_name_snapshot=fi.name,
                    unit_price=fi.price,
                    quantity=qty,
                    subtotal=sub,
                )
            )
        ord_obj = Order(
            order_number=f"CIQ-{odate.strftime('%Y%m%d')}-{1001 + idx}",
            student_id=stu.id,
            slot_id=sl.id,
            order_date=odate,
            status=st,
            payment_status=pay_st,
            payment_method="pay_at_counter",
            total_amount=total,
            estimated_wait_mins=wait_m,
            accepted_at=(datetime.now(timezone.utc) - timedelta(minutes=20)) if st in ("accepted", "preparing", "ready", "collected") else None,
            ready_at=(datetime.now(timezone.utc) - timedelta(minutes=5)) if st in ("ready", "collected") else None,
            collected_at=(datetime.now(timezone.utc) - timedelta(minutes=2)) if st == "collected" else None,
            is_demo=True,
        )
        ord_obj.items = order_items
        db.add(ord_obj)
        db.flush()

        token_code = f"TK{odate.strftime('%m%d')}{501 + idx}"
        db.add(
            OrderToken(
                order_id=ord_obj.id,
                token_code=token_code,
                qr_payload=json.dumps({"order_number": ord_obj.order_number, "token": token_code}),
                is_used=(st == "collected"),
                used_at=(datetime.now(timezone.utc) - timedelta(minutes=2)) if st == "collected" else None,
                verified_by=admin_user.id if st == "collected" else None,
            )
        )
        created_orders.append(ord_obj)

    # 12. Historical Food Consumption & Wastage records (past 7 days)
    wastage_templates = [
        ("lunch", "South Indian Veg Meals", 90.0, 82.0, 4.0, 65.0, "Mild attendance drop on afternoon"),
        ("breakfast", "Idli & Sambar (3 pcs)", 85.0, 81.0, 2.0, 30.0, "Accurate batch estimate"),
        ("dinner", "Chapati & Veg Kurma (3 pcs)", 75.0, 64.0, 7.0, 50.0, "Students opted for outside snacks"),
        ("lunch", "Chettinad Chicken Curry & Rice", 60.0, 58.0, 1.0, 110.0, "High demand dish"),
        ("snacks", "Onion Pakoda", 50.0, 41.0, 5.0, 22.0, "Rainy weather reduced evening footfall"),
    ]
    for d_off in range(1, 8):
        rec_d = today - timedelta(days=d_off)
        tpl = wastage_templates[d_off % len(wastage_templates)]
        sess, dname, prep, srv, disc, unit_cost, reason = tpl
        # Slight realistic daily variation
        prep_q = prep + (d_off % 3) * 4
        srv_q = min(prep_q, srv + (d_off % 2) * 3)
        rem_q = max(0.0, prep_q - srv_q)
        disc_q = min(rem_q, disc)
        surplus_pct = round((rem_q / prep_q) * 100, 2) if prep_q > 0 else 0.0
        waste_pct = round((disc_q / prep_q) * 100, 2) if prep_q > 0 else 0.0
        fi_match = by_name.get(dname)
        db.add(
            FoodWastage(
                record_date=rec_d,
                meal_session=sess,
                food_item_id=fi_match.id if fi_match else None,
                dish_name=dname,
                prepared_quantity=prep_q,
                served_quantity=srv_q,
                remaining_quantity=rem_q,
                discarded_quantity=disc_q,
                unit="servings",
                surplus_quantity=rem_q,
                surplus_percentage=surplus_pct,
                actual_waste_percentage=waste_pct,
                estimated_cost_loss=round(disc_q * unit_cost, 2),
                reason=reason,
                recorded_by=admin_user.id,
                is_demo=True,
            )
        )

    # 13. Feedback & Ratings
    feedback_samples = [
        (hostel_profiles[0], "Masala Dosa", 5, 5, 5, 4, "Crispy dosa and fresh coconut chutney today!", False, "resolved"),
        (day_profiles[0], "Chicken Biryani & Egg Raita", 5, 5, 4, 5, "Generous portion and great aroma.", False, "resolved"),
        (hostel_profiles[2], "South Indian Veg Meals", 4, 4, 5, 4, "Sambar and rasam tasted homely.", False, "resolved"),
        (hostel_profiles[3], "Chapati & Veg Kurma (3 pcs)", 3, 3, 4, 3, "Chapatis could be served a bit warmer after 8:30 PM.", True, "open"),
        (day_profiles[1], "Madras Filter Coffee", 5, 5, 5, 5, "Best filter coffee on campus!", False, "resolved"),
    ]
    for stu, fname, q, t, h, s, comm, is_comp, c_stat in feedback_samples:
        overall = round((q + t + h + s) / 4.0, 2)
        db.add(
            Feedback(
                student_id=stu.id,
                food_item_id=by_name[fname].id,
                quality_rating=q,
                taste_rating=t,
                hygiene_rating=h,
                service_rating=s,
                overall_rating=overall,
                comments=comm,
                is_complaint=is_comp,
                complaint_status=c_stat,
                is_demo=True,
            )
        )

    # 14. Menu Polls
    poll = MenuPoll(
        title="Which special dish would you prefer next Sunday Lunch?",
        description="Vote for your favorite Sunday special! Winning dish will be prioritized in next week's menu.",
        meal_session="lunch",
        target_week_start=current_monday + timedelta(days=7),
        deadline=datetime.now(timezone.utc) + timedelta(days=4),
        status="active",
        created_by=admin_user.id,
    )
    db.add(poll)
    db.flush()

    poll_opts = [
        ("Vegetable Biryani", "veg"),
        ("Chicken Biryani", "non_veg"),
        ("Paneer Fried Rice", "veg"),
        ("Mushroom Biryani", "veg"),
    ]
    opt_objs: list[PollOption] = []
    for label, ftype in poll_opts:
        po = PollOption(poll_id=poll.id, option_label=label, food_type=ftype)
        db.add(po)
        opt_objs.append(po)
    db.flush()

    # Cast sample votes from students (skipping student[0] so demo student can vote live!)
    for idx in range(1, 20):
        chosen_opt = opt_objs[idx % len(opt_objs)]
        db.add(Vote(poll_id=poll.id, option_id=chosen_opt.id, student_id=hostel_profiles[idx].id))

    # 15. Announcements & Calendar Events
    db.add(
        Announcement(
            title="New Weekly Mess Menu Published",
            message="This week's rotating menu is live with Tuesday Chicken, Thursday Mutton, and Saturday Fish specials alongside full vegetarian meals.",
            category="menu",
            target_audience="all",
            is_pinned=True,
            created_by=admin_user.id,
        )
    )
    db.add(
        Announcement(
            title="Sunday Special Poll Open for Voting",
            message="Cast your vote in Menu Voting before Friday 5:00 PM to choose next Sunday's special dish.",
            category="event",
            target_audience="all",
            is_pinned=False,
            created_by=admin_user.id,
        )
    )
    db.add(
        CalendarEvent(
            event_date=today + timedelta(days=5),
            title="Annual Tech Fest Symposium",
            event_type="special_event",
            expected_impact_factor=1.15,
            notes="Expected +15% lunch demand from participating students.",
        )
    )

    # 16. Initial Notifications
    db.add(
        Notification(
            user_id=admin_user.id,
            title="Low Stock Alert: Fresh Chicken & Paneer",
            message="Fresh Chicken (18 kg) and Paneer (9 kg) are below minimum threshold. Review Inventory.",
            notification_type="alert",
            link_url="/admin/inventory",
        )
    )
    db.add(
        Notification(
            user_id=hostel_profiles[0].user_id,
            title="Order Accepted",
            message="Your canteen order for Chicken Biryani & Rose Milk has been accepted by the kitchen.",
            notification_type="order",
            link_url="/student/orders",
        )
    )

    db.flush()

    # 17. Compute today's initial Demand Estimates for all 4 sessions
    recalculate_date_all_sessions(db, today)
    db.commit()

    return {
        "status": "seeded",
        "admin_email": "admin@foodbite.edu",
        "admin_password": admin_pw,
        "student_email": "aarav.student@srishakthi.ac.in",
        "student_password": student_pw,
    }
