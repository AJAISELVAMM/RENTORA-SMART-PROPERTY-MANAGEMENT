from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select

from app.database import SessionLocal
from app.models.core import (
    Document,
    Enquiry,
    Favourite,
    FinancialCategory,
    MaintenanceExpense,
    MaintenanceRequest,
    MaintenanceUpdate,
    Notification,
    NotificationPreference,
    OwnerExpense,
    OwnerIncomeRecord,
    OwnerPaymentSettings,
    Payment,
    PossessionHandover,
    Property,
    PropertyAmenity,
    PropertyImage,
    PropertyLocation,
    PropertyPayment,
    PurchaseNegotiation,
    PurchaseRequest,
    PurchaseTerms,
    RegistrationRecord,
    RentalAgreement,
    RentalContract,
    RentalOccupancyDetails,
    RentalTenant,
    RentSchedule,
    SaleAgreement,
    SaleAgreementVersion,
    SaleStatusHistory,
    SaleTransaction,
    User,
    UserProfile,
    UserRole,
)
from app.utils.security import hash_password, verify_password


PUBLIC_IMAGES_DIR = Path(__file__).resolve().parents[2] / "public" / "images"

DEMO_ACCOUNTS = (
    (
        "owner.demo@rentora.demo",
        "Demo Property Owner",
        "OwnerDemo@123",
        "OWNER",
        "9876543210",
        "42 Diwan Bahadur Road, RS Puram, Coimbatore, Tamil Nadu",
    ),
    (
        "tenant.demo@rentora.demo",
        "Demo Tenant",
        "TenantDemo@123",
        "TENANT",
        "9876543211",
        "14 Taramani Link Road, Velachery, Chennai, Tamil Nadu",
    ),
    (
        "buyer.demo@rentora.demo",
        "Demo Buyer",
        "BuyerDemo@123",
        "BUYER",
        "9876543212",
        "108 12th Main Road, Indiranagar, Bengaluru, Karnataka",
    ),
)


PROPERTY_CATALOG = [
    # A. Independent Houses (4)
    {
        "legacy_titles": [],
        "title": "Modern 2 BHK Independent House in RS Puram",
        "description": (
            "Well-ventilated 2 BHK independent house situated in a quiet residential avenue in RS Puram, Coimbatore. "
            "Features a granite-top kitchen, spacious living hall, two attached bedrooms, rainwater harvesting, and "
            "covered car parking close to VOC Park and major schools."
        ),
        "category": "Residential",
        "property_type": "House",
        "purpose": "RENT",
        "bedrooms": 2,
        "bathrooms": 2,
        "area_sqft": Decimal("1350"),
        "furnishing": "Semi-furnished",
        "floor_number": 0,
        "total_floors": 1,
        "parking": True,
        "monthly_rent": Decimal("22000"),
        "security_deposit": Decimal("66000"),
        "selling_price": None,
        "maintenance_charge": Decimal("1200"),
        "maximum_occupancy": 4,
        "address": "42 Diwan Bahadur Road, RS Puram",
        "full_address": "42 Diwan Bahadur Road, RS Puram, Coimbatore, Tamil Nadu 641002",
        "locality": "RS Puram",
        "city": "Coimbatore",
        "district": "Coimbatore",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "641002",
        "latitude": 11.0086,
        "longitude": 76.9502,
        "landmark": "Near VOC Park & RS Puram Market",
        "status": "AVAILABLE",
        "amenities": ["Covered parking", "Power backup", "Modular kitchen", "Water purifier", "Garden"],
        "images": [
            ("villa-garden.jpg", "Exterior Elevation", True),
            ("living-1.jpg", "Living Room", False),
            ("bedroom-1.jpg", "Master Bedroom", False),
            ("kitchen-1.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Premium 3 BHK Family House in Sadashivanagar",
        "description": (
            "Spacious 3 BHK independent residence near Sankey Tank in Sadashivanagar, Bengaluru. Designed with natural "
            "cross-ventilation, teakwood cabinetry, landscaped sit-out area, and a two-car covered garage."
        ),
        "category": "Residential",
        "property_type": "House",
        "purpose": "SALE",
        "bedrooms": 3,
        "bathrooms": 3,
        "area_sqft": Decimal("2150"),
        "furnishing": "Semi-furnished",
        "floor_number": 0,
        "total_floors": 2,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("18500000"),
        "maintenance_charge": Decimal("2500"),
        "maximum_occupancy": None,
        "address": "18 Sankey Tank Cross Road, Sadashivanagar",
        "full_address": "18 Sankey Tank Cross Road, Sadashivanagar, Bengaluru, Karnataka 560080",
        "locality": "Sadashivanagar",
        "city": "Bengaluru",
        "district": "Bengaluru Urban",
        "state": "Karnataka",
        "country": "India",
        "pincode": "560080",
        "latitude": 13.0068,
        "longitude": 77.5813,
        "landmark": "Near Sankey Tank Park",
        "status": "AVAILABLE",
        "amenities": ["Covered parking", "Power backup", "24×7 security", "CCTV", "Garden", "Modular kitchen"],
        "images": [
            ("villa-luxury.jpg", "Exterior Elevation", True),
            ("living-2.jpg", "Living Room", False),
            ("bedroom-2.jpg", "Bedroom", False),
            ("kitchen-2.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Furnished 2 BHK Independent House on Perundurai Road",
        "description": (
            "Move-in-ready furnished independent home off Perundurai Road in Erode. Includes split air conditioning, "
            "wardrobe units, modular kitchen, inverter backup, and gated compound access."
        ),
        "category": "Residential",
        "property_type": "House",
        "purpose": "RENT",
        "bedrooms": 2,
        "bathrooms": 2,
        "area_sqft": Decimal("1280"),
        "furnishing": "Fully furnished",
        "floor_number": 0,
        "total_floors": 1,
        "parking": True,
        "monthly_rent": Decimal("18500"),
        "security_deposit": Decimal("55500"),
        "selling_price": None,
        "maintenance_charge": Decimal("800"),
        "maximum_occupancy": 4,
        "address": "27 Veerappanchatram Main Street, Perundurai Road",
        "full_address": "27 Veerappanchatram Main Street, Perundurai Road, Erode, Tamil Nadu 638011",
        "locality": "Perundurai Road",
        "city": "Erode",
        "district": "Erode",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "638011",
        "latitude": 11.3358,
        "longitude": 77.7104,
        "landmark": "Near Erode Central Bus Terminus",
        "status": "AVAILABLE",
        "amenities": ["Covered parking", "Air conditioning", "Power backup", "Modular kitchen", "Wi-Fi"],
        "images": [
            ("villa-palm.jpg", "Exterior Elevation", True),
            ("living-3.jpg", "Living Room", False),
            ("bedroom-3.jpg", "Bedroom", False),
            ("kitchen-3.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Modern 3 BHK Duplex House on Avinashi Road",
        "description": (
            "Contemporary 3 BHK duplex independent house on Avinashi Road, Tiruppur with double-height living area, "
            "private terrace garden, solar water heater, and covered two-wheeler and car parking."
        ),
        "category": "Residential",
        "property_type": "House",
        "purpose": "SALE",
        "bedrooms": 3,
        "bathrooms": 3,
        "area_sqft": Decimal("1980"),
        "furnishing": "Semi-furnished",
        "floor_number": 0,
        "total_floors": 2,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("9200000"),
        "maintenance_charge": Decimal("1500"),
        "maximum_occupancy": None,
        "address": "64 Sri Ram Nagar, Avinashi Road",
        "full_address": "64 Sri Ram Nagar, Avinashi Road, Tiruppur, Tamil Nadu 641603",
        "locality": "Avinashi Road",
        "city": "Tiruppur",
        "district": "Tiruppur",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "641603",
        "latitude": 11.1165,
        "longitude": 77.3398,
        "landmark": "Near Pushpa Theatre Junction",
        "status": "AVAILABLE",
        "amenities": ["Covered parking", "CCTV", "Power backup", "Garden", "Modular kitchen"],
        "images": [
            ("villa-pool.jpg", "Exterior Elevation", True),
            ("living-4.jpg", "Living Room", False),
            ("bedroom-4.jpg", "Bedroom", False),
            ("kitchen-4.jpg", "Kitchen", False),
        ],
    },
    # B. Apartments (5)
    {
        "legacy_titles": ["Rentora Demo Premium Apartment"],
        "title": "Velachery 2 BHK Parkview Apartment",
        "description": (
            "Bright 2 BHK apartment in a gated residential block off Taramani Link Road, Velachery, Chennai. "
            "Includes lift access, 24×7 security, covered parking, and seamless access to MRTS and IT corridors."
        ),
        "category": "Residential",
        "property_type": "Apartment",
        "purpose": "RENT",
        "bedrooms": 2,
        "bathrooms": 2,
        "area_sqft": Decimal("1180"),
        "furnishing": "Semi-furnished",
        "floor_number": 3,
        "total_floors": 5,
        "parking": True,
        "monthly_rent": Decimal("32000"),
        "security_deposit": Decimal("64000"),
        "selling_price": None,
        "maintenance_charge": Decimal("2000"),
        "maximum_occupancy": 4,
        "address": "14 Taramani Link Road, Velachery",
        "full_address": "14 Taramani Link Road, Velachery, Chennai, Tamil Nadu 600042",
        "locality": "Velachery",
        "city": "Chennai",
        "district": "Chennai",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "600042",
        "latitude": 12.9784,
        "longitude": 80.2214,
        "landmark": "Near Velachery MRTS Station",
        "status": "OCCUPIED",
        "amenities": ["Lift", "Covered parking", "Power backup", "24×7 security", "CCTV", "Modular kitchen"],
        "images": [
            ("apartment-1.jpg", "Apartment Exterior", True),
            ("living-1.jpg", "Living Room", False),
            ("bedroom-1.jpg", "Bedroom", False),
            ("kitchen-1.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Compact 1 BHK Apartment in Anna Nagar",
        "description": (
            "Well-maintained 1 BHK apartment on Second Avenue, Anna Nagar West, Chennai. Ideal for working professionals "
            "or couples seeking metro connectivity, lift facility, and quiet residential surroundings."
        ),
        "category": "Residential",
        "property_type": "Apartment",
        "purpose": "RENT",
        "bedrooms": 1,
        "bathrooms": 1,
        "area_sqft": Decimal("680"),
        "furnishing": "Semi-furnished",
        "floor_number": 2,
        "total_floors": 4,
        "parking": True,
        "monthly_rent": Decimal("17500"),
        "security_deposit": Decimal("52500"),
        "selling_price": None,
        "maintenance_charge": Decimal("1000"),
        "maximum_occupancy": 2,
        "address": "92 Second Avenue, Anna Nagar West",
        "full_address": "92 Second Avenue, Anna Nagar West, Chennai, Tamil Nadu 600040",
        "locality": "Anna Nagar",
        "city": "Chennai",
        "district": "Chennai",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "600040",
        "latitude": 13.0850,
        "longitude": 80.2101,
        "landmark": "Near Anna Nagar Tower Metro",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Covered parking", "24×7 security", "Power backup"],
        "images": [
            ("apartment-2.jpg", "Apartment Exterior", True),
            ("living-2.jpg", "Living Room", False),
            ("bedroom-2.jpg", "Bedroom", False),
            ("kitchen-2.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "3 BHK Premium Apartment in Indiranagar",
        "description": (
            "Luxury 3 BHK residence in HAL 2nd Stage, Indiranagar, Bengaluru with floor-to-ceiling balcony glazing, "
            "clubhouse gym, swimming pool, and dual covered basement parking."
        ),
        "category": "Residential",
        "property_type": "Apartment",
        "purpose": "SALE",
        "bedrooms": 3,
        "bathrooms": 3,
        "area_sqft": Decimal("1690"),
        "furnishing": "Fully furnished",
        "floor_number": 6,
        "total_floors": 10,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("16200000"),
        "maintenance_charge": Decimal("4500"),
        "maximum_occupancy": None,
        "address": "108 12th Main Road, HAL 2nd Stage, Indiranagar",
        "full_address": "108 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru, Karnataka 560038",
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "district": "Bengaluru Urban",
        "state": "Karnataka",
        "country": "India",
        "pincode": "560038",
        "latitude": 12.9716,
        "longitude": 77.6412,
        "landmark": "Near Indiranagar Metro Station",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Covered parking", "Gym", "Swimming pool", "24×7 security", "Air conditioning"],
        "images": [
            ("apartment-3.jpg", "Apartment Exterior", True),
            ("living-5.jpg", "Living Room", False),
            ("bedroom-3.jpg", "Bedroom", False),
            ("kitchen-3.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Furnished 2 BHK Apartment in Vijayanagar",
        "description": (
            "Fully furnished 2 BHK apartment in Vijayanagar 2nd Stage, Mysuru featuring wooden flooring in bedrooms, "
            "modular kitchen appliances, wide balcony, and round-the-clock security."
        ),
        "category": "Residential",
        "property_type": "Apartment",
        "purpose": "RENT",
        "bedrooms": 2,
        "bathrooms": 2,
        "area_sqft": Decimal("1140"),
        "furnishing": "Fully furnished",
        "floor_number": 3,
        "total_floors": 6,
        "parking": True,
        "monthly_rent": Decimal("21000"),
        "security_deposit": Decimal("63000"),
        "selling_price": None,
        "maintenance_charge": Decimal("1500"),
        "maximum_occupancy": 4,
        "address": "31 High Tension Double Road, Vijayanagar 2nd Stage",
        "full_address": "31 High Tension Double Road, Vijayanagar 2nd Stage, Mysuru, Karnataka 570017",
        "locality": "Vijayanagar",
        "city": "Mysuru",
        "district": "Mysuru",
        "state": "Karnataka",
        "country": "India",
        "pincode": "570017",
        "latitude": 12.3338,
        "longitude": 76.6152,
        "landmark": "Near Vijayanagar Water Tank Circle",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Covered parking", "24×7 security", "Power backup", "Modular kitchen"],
        "images": [
            ("apartment-4.jpg", "Apartment Exterior", True),
            ("living-4.jpg", "Living Room", False),
            ("bedroom-4.jpg", "Bedroom", False),
            ("kitchen-4.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Race Course 3 BHK Family Apartment",
        "description": (
            "Family-oriented 3 BHK apartment overlooking tree-lined avenues in Race Course, Coimbatore. Offers gated "
            "security, children's play area, visitor parking, and full generator backup."
        ),
        "category": "Residential",
        "property_type": "Apartment",
        "purpose": "RENT",
        "bedrooms": 3,
        "bathrooms": 3,
        "area_sqft": Decimal("1580"),
        "furnishing": "Semi-furnished",
        "floor_number": 4,
        "total_floors": 8,
        "parking": True,
        "monthly_rent": Decimal("34000"),
        "security_deposit": Decimal("102000"),
        "selling_price": None,
        "maintenance_charge": Decimal("2500"),
        "maximum_occupancy": 5,
        "address": "55 Thomas Park Road, Race Course",
        "full_address": "55 Thomas Park Road, Race Course, Coimbatore, Tamil Nadu 641018",
        "locality": "Race Course",
        "city": "Coimbatore",
        "district": "Coimbatore",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "641018",
        "latitude": 11.0018,
        "longitude": 76.9760,
        "landmark": "Near Race Course Walking Track",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Covered parking", "24×7 security", "CCTV", "Play area", "Power backup"],
        "images": [
            ("apartment-1.jpg", "Apartment Exterior", True),
            ("living-3.jpg", "Living Room", False),
            ("bedroom-2.jpg", "Bedroom", False),
            ("kitchen-1.jpg", "Kitchen", False),
        ],
    },
    # C. Commercial / Buildings (3)
    {
        "legacy_titles": [],
        "title": "Gandhipuram Commercial Building Space",
        "description": (
            "Prime roadside commercial floor on Cross Cut Road, Gandhipuram, Coimbatore. Wide glass frontage, high "
            "footfall visibility, dedicated service lift, and three-phase power supply suited for retail or showroom use."
        ),
        "category": "Commercial",
        "property_type": "Showroom",
        "purpose": "RENT",
        "bedrooms": 0,
        "bathrooms": 2,
        "area_sqft": Decimal("2400"),
        "furnishing": "Unfurnished",
        "floor_number": 1,
        "total_floors": 4,
        "parking": True,
        "monthly_rent": Decimal("85000"),
        "security_deposit": Decimal("340000"),
        "selling_price": None,
        "maintenance_charge": Decimal("4500"),
        "maximum_occupancy": None,
        "address": "120 Cross Cut Road, Gandhipuram",
        "full_address": "120 Cross Cut Road, Gandhipuram, Coimbatore, Tamil Nadu 641012",
        "locality": "Gandhipuram",
        "city": "Coimbatore",
        "district": "Coimbatore",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "641012",
        "latitude": 11.0183,
        "longitude": 76.9688,
        "landmark": "Near Gandhipuram Central Bus Stand",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Visitor parking", "Power backup", "CCTV", "Fire safety"],
        "images": [
            ("office-1.jpg", "Building Exterior", True),
            ("office-2.jpg", "Commercial Interior", False),
            ("office-3.jpg", "Common Area", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Koramangala Tech Park Office Suite",
        "description": (
            "Plug-and-play furnished commercial office suite on 80 Feet Road, Koramangala 4th Block, Bengaluru. "
            "Includes 38 workstations, two glass conference rooms, server room, pantry, and basement parking."
        ),
        "category": "Commercial",
        "property_type": "Office",
        "purpose": "RENT",
        "bedrooms": 0,
        "bathrooms": 3,
        "area_sqft": Decimal("3200"),
        "furnishing": "Fully furnished",
        "floor_number": 4,
        "total_floors": 6,
        "parking": True,
        "monthly_rent": Decimal("145000"),
        "security_deposit": Decimal("580000"),
        "selling_price": None,
        "maintenance_charge": Decimal("8000"),
        "maximum_occupancy": None,
        "address": "78 80 Feet Road, 4th Block, Koramangala",
        "full_address": "78 80 Feet Road, 4th Block, Koramangala, Bengaluru, Karnataka 560034",
        "locality": "Koramangala",
        "city": "Bengaluru",
        "district": "Bengaluru Urban",
        "state": "Karnataka",
        "country": "India",
        "pincode": "560034",
        "latitude": 12.9352,
        "longitude": 77.6245,
        "landmark": "Near Sony World Junction",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Covered parking", "Power backup", "24×7 security", "Fire safety", "Air conditioning"],
        "images": [
            ("office-4.jpg", "Office Interior", True),
            ("office-5.jpg", "Workspace Floor", False),
            ("office-1.jpg", "Building Exterior", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "T. Nagar Multi-Floor Commercial Building",
        "description": (
            "Four-storey commercial building off Usman Road in T. Nagar, Chennai. Equipped with passenger elevator, "
            "fire-fighting compliance, full DG backup, and flexible open floor plates for corporate or retail buyers."
        ),
        "category": "Commercial",
        "property_type": "Office",
        "purpose": "SALE",
        "bedrooms": 0,
        "bathrooms": 6,
        "area_sqft": Decimal("5400"),
        "furnishing": "Semi-furnished",
        "floor_number": 0,
        "total_floors": 4,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("46000000"),
        "maintenance_charge": Decimal("12000"),
        "maximum_occupancy": None,
        "address": "19 Usman Road, T. Nagar",
        "full_address": "19 Usman Road, T. Nagar, Chennai, Tamil Nadu 600017",
        "locality": "T. Nagar",
        "city": "Chennai",
        "district": "Chennai",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "600017",
        "latitude": 13.0418,
        "longitude": 80.2341,
        "landmark": "Near Panagal Park",
        "status": "AVAILABLE",
        "amenities": ["Lift", "Visitor parking", "Power backup", "CCTV", "Fire safety", "24×7 security"],
        "images": [
            ("office-5.jpg", "Building Exterior", True),
            ("office-3.jpg", "Office Floor", False),
            ("office-2.jpg", "Common Lobby", False),
        ],
    },
    # D. Villas (2)
    {
        "legacy_titles": ["Rentora Demo Garden Villa"],
        "title": "OMR Garden Courtyard Villa",
        "description": (
            "Independent 3 BHK gated community villa in Sholinganallur along Old Mahabalipuram Road, Chennai. "
            "Features a private landscaped lawn, modular kitchen, servant quarters, and clubhouse privileges."
        ),
        "category": "Residential",
        "property_type": "Villa",
        "purpose": "SALE",
        "bedrooms": 3,
        "bathrooms": 3,
        "area_sqft": Decimal("2200"),
        "furnishing": "Semi-furnished",
        "floor_number": 0,
        "total_floors": 2,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("12500000"),
        "maintenance_charge": Decimal("3500"),
        "maximum_occupancy": None,
        "address": "88 Sholinganallur Avenue, OMR",
        "full_address": "88 Sholinganallur Avenue, OMR, Chennai, Tamil Nadu 600119",
        "locality": "OMR",
        "city": "Chennai",
        "district": "Chennai",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "600119",
        "latitude": 12.9010,
        "longitude": 80.2279,
        "landmark": "Near Sholinganallur IT Corridor",
        "status": "AVAILABLE",
        "amenities": ["Covered parking", "Garden", "24×7 security", "CCTV", "Power backup", "Gym"],
        "images": [
            ("villa-garden.jpg", "Villa Exterior", True),
            ("living-5.jpg", "Living Room", False),
            ("bedroom-4.jpg", "Master Bedroom", False),
            ("kitchen-2.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Gokulam Heritage Courtyard Villa",
        "description": (
            "Architect-designed 4 BHK courtyard villa in Gokulam 3rd Stage, Mysuru with private plunge pool, "
            "teakwood finishes, solar power backup, and serene tree-lined surroundings."
        ),
        "category": "Residential",
        "property_type": "Villa",
        "purpose": "SALE",
        "bedrooms": 4,
        "bathrooms": 4,
        "area_sqft": Decimal("2850"),
        "furnishing": "Fully furnished",
        "floor_number": 0,
        "total_floors": 2,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("14800000"),
        "maintenance_charge": Decimal("3000"),
        "maximum_occupancy": None,
        "address": "24 Contour Road, Gokulam 3rd Stage",
        "full_address": "24 Contour Road, Gokulam 3rd Stage, Mysuru, Karnataka 570002",
        "locality": "Gokulam",
        "city": "Mysuru",
        "district": "Mysuru",
        "state": "Karnataka",
        "country": "India",
        "pincode": "570002",
        "latitude": 12.3274,
        "longitude": 76.6251,
        "landmark": "Near Gokulam Park",
        "status": "AVAILABLE",
        "amenities": ["Covered parking", "Swimming pool", "Garden", "Air conditioning", "24×7 security", "CCTV"],
        "images": [
            ("villa-night.webp", "Villa Exterior", True),
            ("villa-pool.jpg", "Courtyard Pool", False),
            ("living-2.jpg", "Living Room", False),
            ("bedroom-3.jpg", "Bedroom", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Race Course Heritage Sale Villa, Coimbatore",
        "description": (
            "Corner heritage-style 4 BHK residence on Thomas Park Road, Race Course, Coimbatore with landscaped garden, "
            "teakwood joinery, covered two-car porch, and tranquil tree-canopy frontage."
        ),
        "category": "Residential",
        "property_type": "Villa",
        "purpose": "SALE",
        "bedrooms": 4,
        "bathrooms": 4,
        "area_sqft": Decimal("3200"),
        "furnishing": "Fully furnished",
        "floor_number": 0,
        "total_floors": 2,
        "parking": True,
        "monthly_rent": None,
        "security_deposit": None,
        "selling_price": Decimal("19500000"),
        "maintenance_charge": Decimal("2500"),
        "maximum_occupancy": None,
        "address": "18 Thomas Park Road, Race Course",
        "full_address": "18 Thomas Park Road, Race Course, Coimbatore, Tamil Nadu 641018",
        "locality": "Race Course",
        "city": "Coimbatore",
        "district": "Coimbatore",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "641018",
        "latitude": 11.0018,
        "longitude": 76.9762,
        "landmark": "Near Race Course Walking Track",
        "status": "SOLD",
        "approval_status": "APPROVED",
        "amenities": ["Covered parking", "Garden", "Air conditioning", "24×7 security", "CCTV", "Power backup"],
        "images": [
            ("villa-luxury.jpg", "Villa Exterior", True),
            ("living-1.jpg", "Living Room", False),
            ("bedroom-2.jpg", "Master Bedroom", False),
            ("kitchen-1.jpg", "Kitchen", False),
        ],
    },
    {
        "legacy_titles": [],
        "title": "Peelamedu Studio Suite Near Airport",
        "description": (
            "Compact 1 BHK executive apartment off Avinashi Road in Peelamedu, Coimbatore with lift access, "
            "balcony overlooking the avenue, modular pantry, and reserved two-wheeler parking."
        ),
        "category": "Residential",
        "property_type": "Apartment",
        "purpose": "RENT",
        "bedrooms": 1,
        "bathrooms": 1,
        "area_sqft": Decimal("680"),
        "furnishing": "Semi-furnished",
        "floor_number": 3,
        "total_floors": 4,
        "parking": True,
        "monthly_rent": Decimal("15500"),
        "security_deposit": Decimal("45000"),
        "selling_price": None,
        "maintenance_charge": Decimal("1000"),
        "maximum_occupancy": 2,
        "address": "77 Avinashi Road, Peelamedu",
        "full_address": "77 Avinashi Road, Peelamedu, Coimbatore, Tamil Nadu 641004",
        "locality": "Peelamedu",
        "city": "Coimbatore",
        "district": "Coimbatore",
        "state": "Tamil Nadu",
        "country": "India",
        "pincode": "641004",
        "latitude": 11.0285,
        "longitude": 77.0247,
        "landmark": "Near PSG Tech Campus",
        "status": "AVAILABLE",
        "approval_status": "PENDING",
        "amenities": ["Lift", "Power backup", "CCTV", "Covered parking"],
        "images": [
            ("apartment-3.jpg", "Exterior", True),
            ("living-4.jpg", "Living Room", False),
            ("bedroom-3.jpg", "Bedroom", False),
        ],
    },
]


def _image_file_size(filename: str) -> int:
    path = PUBLIC_IMAGES_DIR / filename
    return path.stat().st_size if path.is_file() else 0


def ensure_demo_user(db, email, full_name, password, role, phone, address):
    user = db.scalar(select(User).where(User.email == email))
    created = False
    if not user:
        user = User(
            full_name=full_name,
            email=email,
            phone=phone,
            password_hash=hash_password(password),
            role=role,
            is_verified=True,
            is_active=True,
        )
        db.add(user)
        db.flush()
        created = True
    else:
        user.full_name = full_name
        user.role = role
        user.is_verified = True
        user.is_active = True
        if not user.phone:
            user.phone = phone
        try:
            valid_pw = verify_password(password, user.password_hash)
        except Exception:
            valid_pw = False
        if not valid_pw:
            user.password_hash = hash_password(password)

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    default_city_landmarks = {
        "OWNER": ("Coimbatore", "Near VOC Park, RS Puram"),
        "TENANT": ("Chennai", "Near Velachery MRTS Station"),
        "BUYER": ("Bengaluru", "Near Indiranagar 100ft Road"),
    }
    def_city, def_landmark = default_city_landmarks.get(role, ("Coimbatore", "City Center"))
    if not profile:
        db.add(UserProfile(user_id=user.id, address=address, city=def_city, landmark=def_landmark))
    else:
        if not profile.address or profile.address == "Demonstration account":
            profile.address = address
        if not profile.city:
            profile.city = def_city
        if not profile.landmark:
            profile.landmark = def_landmark

    if not db.scalar(select(UserRole).where(UserRole.user_id == user.id, UserRole.role == role)):
        db.add(UserRole(user_id=user.id, role=role))

    if not db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id)):
        db.add(NotificationPreference(user_id=user.id))

    if role == "OWNER":
        if not user.upi_id:
            user.upi_id = "owner.demo@okicici"
        if not db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == user.id)):
            db.add(
                OwnerPaymentSettings(
                    owner_id=user.id,
                    upi_id="owner.demo@okicici",
                    display_name=full_name,
                    mobile_number=phone,
                    instructions="Include property title and month in the transfer remarks.",
                    accepted_methods="UPI,NEFT",
                    is_active=True,
                )
            )

    return user, created


def upsert_property(db, owner_id: str, spec: dict) -> tuple[Property, bool]:
    candidate_titles = [spec["title"], *spec.get("legacy_titles", [])]
    prop = db.scalar(
        select(Property).where(
            Property.owner_id == owner_id,
            Property.title.in_(candidate_titles),
        )
    )
    created = False
    if not prop:
        prop = Property(owner_id=owner_id, title=spec["title"], purpose=spec["purpose"])
        db.add(prop)
        created = True

    prop.title = spec["title"]
    prop.description = spec["description"]
    prop.category = spec["category"]
    prop.property_type = spec["property_type"]
    prop.purpose = spec["purpose"]
    prop.bedrooms = spec["bedrooms"]
    prop.bathrooms = spec["bathrooms"]
    prop.area_sqft = spec["area_sqft"]
    prop.furnishing = spec["furnishing"]
    prop.floor_number = spec["floor_number"]
    prop.total_floors = spec["total_floors"]
    prop.parking = spec["parking"]
    prop.monthly_rent = spec["monthly_rent"]
    prop.security_deposit = spec["security_deposit"]
    prop.selling_price = spec["selling_price"]
    prop.maintenance_charge = spec["maintenance_charge"]
    prop.maximum_occupancy = spec["maximum_occupancy"]
    prop.address = spec["address"]
    prop.full_address = spec["full_address"]
    prop.locality = spec["locality"]
    prop.city = spec["city"]
    prop.district = spec["district"]
    prop.state = spec["state"]
    prop.country = spec["country"]
    prop.pincode = spec["pincode"]
    prop.latitude = spec["latitude"]
    prop.longitude = spec["longitude"]
    prop.availability_date = date.today()
    prop.status = spec["status"]
    prop.approval_status = spec.get("approval_status", "APPROVED")
    db.flush()

    loc = db.scalar(select(PropertyLocation).where(PropertyLocation.property_id == prop.id))
    if not loc:
        loc = PropertyLocation(
            property_id=prop.id,
            latitude=spec["latitude"],
            longitude=spec["longitude"],
        )
        db.add(loc)
    loc.latitude = spec["latitude"]
    loc.longitude = spec["longitude"]
    loc.address = spec["address"]
    loc.city = spec["city"]
    loc.state = spec["state"]
    loc.pincode = spec["pincode"]
    loc.landmark = spec["landmark"]
    loc.location_accuracy = None

    existing_amenities = {
        a.name: a
        for a in db.scalars(select(PropertyAmenity).where(PropertyAmenity.property_id == prop.id)).all()
    }
    for name in spec["amenities"]:
        if name not in existing_amenities:
            db.add(PropertyAmenity(property_id=prop.id, name=name))

    existing_images = {
        img.storage_path: img
        for img in db.scalars(select(PropertyImage).where(PropertyImage.property_id == prop.id)).all()
    }
    for idx, (filename, room_category, is_cover) in enumerate(spec["images"]):
        url = f"/images/{filename}"
        size = _image_file_size(filename)
        if url not in existing_images:
            db.add(
                PropertyImage(
                    property_id=prop.id,
                    image_url=url,
                    storage_path=url,
                    room_category=room_category,
                    is_cover=is_cover,
                    display_order=idx,
                    file_size=size,
                )
            )
        else:
            img = existing_images[url]
            img.image_url = url
            img.room_category = room_category
            img.is_cover = is_cover
            img.display_order = idx
            img.file_size = size

    return prop, created


def main():
    db = SessionLocal()
    try:
        users = {}
        created_users = []
        for email, full_name, password, role, phone, address in DEMO_ACCOUNTS:
            user, created = ensure_demo_user(db, email, full_name, password, role, phone, address)
            users[role] = user
            if created:
                created_users.append(email)

        owner = users["OWNER"]
        tenant = users["TENANT"]
        buyer = users["BUYER"]
        db.commit()

        properties_by_title = {}
        created_properties = 0
        for spec in PROPERTY_CATALOG:
            prop, created = upsert_property(db, owner.id, spec)
            properties_by_title[prop.title] = prop
            if created:
                created_properties += 1
        db.commit()

        rented_prop = properties_by_title["Velachery 2 BHK Parkview Apartment"]
        rs_puram_house = properties_by_title["Modern 2 BHK Independent House in RS Puram"]
        omr_villa = properties_by_title["OMR Garden Courtyard Villa"]
        sadashiva_house = properties_by_title["Premium 3 BHK Family House in Sadashivanagar"]
        indiranagar_apt = properties_by_title["3 BHK Premium Apartment in Indiranagar"]
        sold_prop = properties_by_title["Race Course Heritage Sale Villa, Coimbatore"]
        commercial_prop = properties_by_title["Gandhipuram Commercial Building Space"]

        # 1. Rental contract & tenancy link for Demo Tenant
        contract = db.scalar(
            select(RentalContract).where(
                RentalContract.property_id == rented_prop.id,
                RentalContract.owner_id == owner.id,
                RentalContract.tenant_id == tenant.id,
            )
        )
        if not contract:
            contract = RentalContract(
                property_id=rented_prop.id,
                owner_id=owner.id,
                tenant_id=tenant.id,
                monthly_rent=Decimal("32000"),
                security_deposit=Decimal("64000"),
                start_date=date.today().replace(month=1, day=1),
                end_date=date.today().replace(year=date.today().year + 1),
                rent_due_day=5,
                contract_status="ACTIVE",
            )
            db.add(contract)
            db.flush()

        if not db.scalar(
            select(RentalTenant).where(
                RentalTenant.rental_contract_id == contract.id,
                RentalTenant.tenant_id == tenant.id,
            )
        ):
            db.add(RentalTenant(rental_contract_id=contract.id, tenant_id=tenant.id))

        if not db.scalar(
            select(RentalOccupancyDetails).where(RentalOccupancyDetails.rental_contract_id == contract.id)
        ):
            db.add(
                RentalOccupancyDetails(
                    rental_contract_id=contract.id,
                    adult_count=2,
                    child_count=0,
                    total_members=2,
                    occupancy_type="Family",
                    expected_move_in_date=contract.start_date,
                )
            )

        # Ensure pending rent schedules
        due_this_month = date.today().replace(day=5)
        due_next_month = (due_this_month + timedelta(days=32)).replace(day=5)
        for sched_due in (due_this_month, due_next_month):
            if not db.scalar(
                select(RentSchedule).where(
                    RentSchedule.rental_contract_id == contract.id,
                    RentSchedule.due_date == sched_due,
                )
            ):
                db.add(
                    RentSchedule(
                        rental_contract_id=contract.id,
                        due_date=sched_due,
                        amount=Decimal("32000"),
                        status="PENDING",
                    )
                )

        # Rental Agreement: never mark signed without real signature PNG records
        agreement = db.scalar(
            select(RentalAgreement).where(
                RentalAgreement.rental_contract_id == contract.id,
                RentalAgreement.agreement_number == "DEMO-RENTAL-001",
            )
        )
        terms_payload = {
            "monthly_rent": 32000,
            "security_deposit": 64000,
            "rent_due_day": 5,
            "notice_period_days": 60,
            "maintenance_responsibility": "Tenant",
            "clauses": [
                "Monthly rent of INR 32,000 is payable on or before the 5th day of each calendar month.",
                "Security deposit of INR 64,000 is refundable upon handover after settling documented dues.",
                "Either party shall provide 60 days written notice prior to termination.",
                "The premises shall be used strictly for residential occupancy.",
            ],
        }
        if not agreement:
            agreement = RentalAgreement(
                rental_contract_id=contract.id,
                agreement_status="PENDING_TENANT_REVIEW",
                owner_signature_status="PENDING",
                tenant_signature_status="PENDING",
                start_date=contract.start_date,
                end_date=contract.end_date,
                agreement_number="DEMO-RENTAL-001",
                structured_terms=terms_payload,
            )
            db.add(agreement)
        else:
            agreement.agreement_status = "PENDING_TENANT_REVIEW"
            agreement.owner_signature_status = "PENDING"
            agreement.tenant_signature_status = "PENDING"
            agreement.structured_terms = terms_payload

        # 2. Payments: never mark unverified payments as verified
        p1 = db.scalar(select(Payment).where(Payment.transaction_reference == "DEMO-RENT-PAYMENT-001"))
        if not p1:
            p1 = Payment(
                rental_contract_id=contract.id,
                owner_id=owner.id,
                tenant_id=tenant.id,
                property_id=rented_prop.id,
                amount=Decimal("32000"),
                payment_purpose="Monthly Rent",
                payment_type="RENT",
                payment_method="UPI",
                transaction_reference="DEMO-RENT-PAYMENT-001",
                payment_date=date.today() - timedelta(days=2),
                due_date=due_this_month,
                payment_status="VERIFICATION_PENDING",
            )
            db.add(p1)
            db.flush()
        else:
            p1.payment_status = "VERIFICATION_PENDING"
            p1.verified_at = None
            p1.verified_by = None

        # Remove any income record linked to an unverified payment
        unverified_income = db.scalar(select(OwnerIncomeRecord).where(OwnerIncomeRecord.payment_id == p1.id))
        if unverified_income:
            db.delete(unverified_income)

        if not db.scalar(select(Payment).where(Payment.transaction_reference == "RNT-DUE-NEXT-002")):
            db.add(
                Payment(
                    rental_contract_id=contract.id,
                    owner_id=owner.id,
                    tenant_id=tenant.id,
                    property_id=rented_prop.id,
                    amount=Decimal("32000"),
                    payment_purpose="Monthly Rent",
                    payment_type="RENT",
                    payment_method="UPI",
                    transaction_reference="RNT-DUE-NEXT-002",
                    payment_date=due_next_month,
                    due_date=due_next_month,
                    payment_status="PENDING",
                )
            )

        # Ensure historical PAID rent records (last 6 months) for realistic rent history & charts
        today = date.today()
        for delta in range(1, 7):
            total_m = today.year * 12 + (today.month - 1) - delta
            hy, hm = total_m // 12, (total_m % 12) + 1
            hist_due = date(hy, hm, 5)
            hist_ref = f"DEMO-RENT-HIST-{hy:04d}{hm:02d}"
            hist_pay = db.scalar(select(Payment).where(Payment.transaction_reference == hist_ref))
            if not hist_pay:
                hist_pay = Payment(
                    rental_contract_id=contract.id,
                    owner_id=owner.id,
                    tenant_id=tenant.id,
                    property_id=rented_prop.id,
                    amount=Decimal("32000"),
                    payment_purpose="Monthly Rent",
                    payment_type="RENT",
                    payment_method="UPI",
                    transaction_reference=hist_ref,
                    payment_date=hist_due,
                    due_date=hist_due,
                    payment_status="PAID",
                    verified_at=datetime.combine(hist_due, datetime.min.time()) + timedelta(hours=14),
                    verified_by=owner.id,
                )
                db.add(hist_pay)
                db.flush()
            if not db.scalar(select(OwnerIncomeRecord).where(OwnerIncomeRecord.payment_id == hist_pay.id)):
                db.add(
                    OwnerIncomeRecord(
                        owner_id=owner.id,
                        property_id=rented_prop.id,
                        payment_id=hist_pay.id,
                        amount=Decimal("32000"),
                        transaction_date=hist_due,
                    )
                )
            if not db.scalar(
                select(RentSchedule).where(
                    RentSchedule.rental_contract_id == contract.id,
                    RentSchedule.due_date == hist_due,
                )
            ):
                db.add(
                    RentSchedule(
                        rental_contract_id=contract.id,
                        due_date=hist_due,
                        amount=Decimal("32000"),
                        status="PAID",
                    )
                )

        # Rental income history from additional occupied / commercial portfolio properties
        for delta in range(1, 6):
            total_m = today.year * 12 + (today.month - 1) - delta
            hy, hm = total_m // 12, (total_m % 12) + 1
            inc_date = date(hy, hm, 7)
            comm_ref = f"DEMO-COMM-HIST-{hy:04d}{hm:02d}"
            comm_pay = db.scalar(select(Payment).where(Payment.transaction_reference == comm_ref))
            if not comm_pay:
                comm_pay = Payment(
                    owner_id=owner.id,
                    tenant_id=tenant.id,
                    property_id=commercial_prop.id,
                    amount=Decimal("68000"),
                    payment_purpose="Commercial Lease Rent",
                    payment_type="RENT",
                    payment_method="BANK_TRANSFER",
                    transaction_reference=comm_ref,
                    payment_date=inc_date,
                    due_date=inc_date,
                    payment_status="PAID",
                    verified_at=datetime.combine(inc_date, datetime.min.time()) + timedelta(hours=11),
                    verified_by=owner.id,
                )
                db.add(comm_pay)
                db.flush()
            if not db.scalar(select(OwnerIncomeRecord).where(OwnerIncomeRecord.payment_id == comm_pay.id)):
                db.add(
                    OwnerIncomeRecord(
                        owner_id=owner.id,
                        property_id=commercial_prop.id,
                        payment_id=comm_pay.id,
                        amount=Decimal("68000"),
                        transaction_date=inc_date,
                    )
                )

        # Financial categories & multi-month categorized owner expenses
        categories_map = {}
        for cat_name in (
            "Maintenance & repairs",
            "Property Tax",
            "Utilities & Electricity",
            "Insurance",
            "Society & Security",
        ):
            cat = db.scalar(select(FinancialCategory).where(FinancialCategory.name == cat_name))
            if not cat:
                cat = FinancialCategory(name=cat_name, category_type="EXPENSE")
                db.add(cat)
                db.flush()
            categories_map[cat_name] = cat.id

        expense_seeds = [
            ("DEMO-EXPENSE-001", rented_prop.id, "Maintenance & repairs", Decimal("1800"), "Plumbing inspection and angle valve replacement", 10),
            ("DEMO-EXP-HIST-02", rented_prop.id, "Society & Security", Decimal("3200"), "Monthly apartment association maintenance charges", 38),
            ("DEMO-EXP-HIST-03", rs_puram_house.id, "Property Tax", Decimal("6400"), "Half-yearly municipal property tax assessment", 65),
            ("DEMO-EXP-HIST-04", commercial_prop.id, "Utilities & Electricity", Decimal("4800"), "Common area backup generator servicing & diesel", 92),
            ("DEMO-EXP-HIST-05", rented_prop.id, "Insurance", Decimal("4500"), "Comprehensive home structure & fixture insurance", 120),
            ("DEMO-EXP-HIST-06", rs_puram_house.id, "Maintenance & repairs", Decimal("5500"), "Exterior waterproofing and balcony repainting", 148),
            ("DEMO-EXP-HIST-07", commercial_prop.id, "Society & Security", Decimal("4200"), "CCTV DVR upgrade and security gate maintenance", 172),
            ("DEMO-EXP-HIST-08", omr_villa.id, "Utilities & Electricity", Decimal("2900"), "Garden irrigation pump repair & electrical check", 45),
        ]
        for ref, prop_id, cat_name, amt, desc, days_ago in expense_seeds:
            exp = db.scalar(
                select(OwnerExpense).where(OwnerExpense.owner_id == owner.id, OwnerExpense.receipt_reference == ref)
            )
            if not exp:
                db.add(
                    OwnerExpense(
                        owner_id=owner.id,
                        property_id=prop_id,
                        category_id=categories_map[cat_name],
                        amount=amt,
                        description=desc,
                        transaction_date=today - timedelta(days=days_ago),
                        receipt_reference=ref,
                    )
                )
            else:
                exp.category_id = categories_map[cat_name]
                exp.description = desc

        # 3. Maintenance requests
        m1 = db.scalar(
            select(MaintenanceRequest).where(
                MaintenanceRequest.property_id == rented_prop.id,
                MaintenanceRequest.owner_id == owner.id,
                MaintenanceRequest.tenant_id == tenant.id,
                MaintenanceRequest.category == "PLUMBING",
            )
        )
        if not m1:
            m1 = MaintenanceRequest(
                property_id=rented_prop.id,
                tenant_id=tenant.id,
                owner_id=owner.id,
                category="PLUMBING",
                description="Kitchen sink mixer tap is dripping continuously and needs washer replacement.",
                priority="MEDIUM",
                status="SUBMITTED",
                problem_location="Kitchen",
                problem_description="Kitchen sink mixer tap is dripping continuously and needs washer replacement.",
                problem_images=["/images/kitchen-1.jpg"],
                additional_notes="Available between 10 AM and 1 PM on weekdays.",
            )
            db.add(m1)
            db.flush()
            db.add(
                MaintenanceUpdate(
                    maintenance_id=m1.id,
                    actor_id=tenant.id,
                    status="SUBMITTED",
                    note="Maintenance request submitted with kitchen inspection photo.",
                )
            )
        else:
            m1.description = "Kitchen sink mixer tap is dripping continuously and needs washer replacement."
            m1.problem_description = m1.description
            m1.additional_notes = "Available between 10 AM and 1 PM on weekdays."
            if not m1.problem_images:
                m1.problem_images = ["/images/kitchen-1.jpg"]

        m2 = db.scalar(
            select(MaintenanceRequest).where(
                MaintenanceRequest.property_id == rented_prop.id,
                MaintenanceRequest.owner_id == owner.id,
                MaintenanceRequest.tenant_id == tenant.id,
                MaintenanceRequest.category == "ELECTRICAL",
            )
        )
        if not m2:
            m2 = MaintenanceRequest(
                property_id=rented_prop.id,
                tenant_id=tenant.id,
                owner_id=owner.id,
                category="ELECTRICAL",
                description="Master bedroom ceiling fan regulator operates only at full speed.",
                priority="LOW",
                status="IN_PROGRESS",
                assigned_provider_name="Suresh Electrical Services",
                worker_name="Suresh Kumar",
                worker_mobile="9840112233",
                assigned_service_category="Electrical",
                expected_visit_date=date.today() + timedelta(days=2),
                expected_visit_time="11:00",
                estimated_cost=Decimal("650"),
                problem_location="Master Bedroom",
                problem_description="Master bedroom ceiling fan regulator operates only at full speed.",
                problem_images=["/images/bedroom-1.jpg"],
                owner_response="Electrician scheduled for regulator replacement.",
            )
            db.add(m2)
            db.flush()
            db.add(
                MaintenanceUpdate(
                    maintenance_id=m2.id,
                    actor_id=owner.id,
                    status="IN_PROGRESS",
                    note="Assigned technician Suresh Kumar for inspection.",
                )
            )
        if not db.scalar(select(MaintenanceExpense).where(MaintenanceExpense.maintenance_id == m2.id)):
            db.add(
                MaintenanceExpense(
                    maintenance_id=m2.id,
                    amount=Decimal("650"),
                    description="Ceiling fan regulator module and wiring inspection",
                )
            )

        # 4. Buyer & Tenant favourites
        for fav_user, fav_prop in (
            (buyer, omr_villa),
            (buyer, sadashiva_house),
            (buyer, indiranagar_apt),
            (tenant, rs_puram_house),
        ):
            if not db.scalar(
                select(Favourite).where(Favourite.user_id == fav_user.id, Favourite.property_id == fav_prop.id)
            ):
                db.add(Favourite(user_id=fav_user.id, property_id=fav_prop.id))

        # 5. Enquiries (Buyer + Tenant)
        e1 = db.scalar(
            select(Enquiry).where(Enquiry.property_id == omr_villa.id, Enquiry.user_id == buyer.id)
        )
        if not e1:
            e1 = Enquiry(
                property_id=omr_villa.id,
                user_id=buyer.id,
                message="Interested in scheduling a weekend site visit for the OMR villa.",
                status="VISIT_SCHEDULED",
                visit_date=datetime.utcnow() + timedelta(days=3),
                owner_notes="Confirmed gate pass for Saturday morning viewing.",
            )
            db.add(e1)
        else:
            e1.message = "Interested in scheduling a weekend site visit for the OMR villa."
            if not e1.visit_date:
                e1.visit_date = datetime.utcnow() + timedelta(days=3)
                e1.status = "VISIT_SCHEDULED"

        e_sadashiva = db.scalar(
            select(Enquiry).where(Enquiry.property_id == sadashiva_house.id, Enquiry.user_id == buyer.id)
        )
        sadashiva_date = today + timedelta(days=2)
        if not e_sadashiva:
            e_sadashiva = Enquiry(
                property_id=sadashiva_house.id,
                user_id=buyer.id,
                message="Could you share khata extract availability and confirm a property visit this week?",
                status="VISIT_ACCEPTED",
                visit_status="ACCEPTED",
                visit_date=datetime.combine(sadashiva_date, datetime.min.time().replace(hour=10, minute=30)),
                requested_visit_date=sadashiva_date,
                requested_visit_time="10:30",
                confirmed_visit_date=sadashiva_date,
                confirmed_visit_time="10:30",
                owner_message="Visit accepted. Gate access and property documents are ready for viewing.",
                owner_notes="Visit accepted. Gate access and property documents are ready for viewing.",
                visit_responded_at=datetime.utcnow(),
            )
            db.add(e_sadashiva)
            db.flush()
        else:
            e_sadashiva.status = "VISIT_ACCEPTED"
            e_sadashiva.visit_status = "ACCEPTED"
            if not e_sadashiva.requested_visit_date:
                e_sadashiva.requested_visit_date = sadashiva_date
                e_sadashiva.requested_visit_time = "10:30"
            if not e_sadashiva.confirmed_visit_date:
                e_sadashiva.confirmed_visit_date = sadashiva_date
                e_sadashiva.confirmed_visit_time = "10:30"
            if not e_sadashiva.visit_date:
                e_sadashiva.visit_date = datetime.combine(sadashiva_date, datetime.min.time().replace(hour=10, minute=30))

        e_visit = db.scalar(
            select(Enquiry).where(Enquiry.property_id == indiranagar_apt.id, Enquiry.user_id == buyer.id)
        )
        indiranagar_date = today + timedelta(days=4)
        if not e_visit:
            e_visit = Enquiry(
                property_id=indiranagar_apt.id,
                user_id=buyer.id,
                message="Requesting a guided apartment visit this week to inspect natural lighting and parking.",
                status="VISIT_SCHEDULED",
                visit_status="PENDING",
                visit_date=datetime.combine(indiranagar_date, datetime.min.time().replace(hour=11, minute=0)),
                requested_visit_date=indiranagar_date,
                requested_visit_time="11:00",
            )
            db.add(e_visit)
            db.flush()
        elif not e_visit.visit_status:
            e_visit.visit_status = "PENDING"
            e_visit.requested_visit_date = indiranagar_date
            e_visit.requested_visit_time = "11:00"

        # Pre-seeded COMPLETED SaleTransaction for SOLD showcase property
        sold_tx = db.scalar(select(SaleTransaction).where(SaleTransaction.property_id == sold_prop.id))
        if not sold_tx:
            sold_tx = SaleTransaction(
                property_id=sold_prop.id,
                seller_id=owner.id,
                buyer_id=buyer.id,
                agreed_sale_price=Decimal("19500000"),
                advance_amount=Decimal("19500000"),
                balance_amount=Decimal("0"),
                handover_date=today - timedelta(days=18),
                transaction_status="COMPLETED",
                registration_status="COMPLETED",
            )
            db.add(sold_tx)
            db.flush()
            db.add(
                SaleStatusHistory(
                    sale_transaction_id=sold_tx.id,
                    actor_id=owner.id,
                    previous_status="DRAFT",
                    new_status="COMPLETED",
                )
            )

        # Documents for Tenant & Owner
        doc_seeds = [
            (rented_prop.id, contract.id, "AGREEMENT", "Velachery-Rental-Checklist.pdf", "/images/payment-proof.svg", "application/pdf", 18420),
            (rented_prop.id, contract.id, "PROPERTY_TAX", "Velachery-Property-Tax-Receipt-2026.pdf", "/images/payment-proof.svg", "application/pdf", 24110),
            (omr_villa.id, None, "TITLE_DEED", "OMR-Villa-Encumbrance-Summary.pdf", "/images/payment-proof.svg", "application/pdf", 31200),
        ]
        for doc_prop_id, doc_contract_id, doc_type, fname, spath, mtype, fsize in doc_seeds:
            if not db.scalar(
                select(Document).where(Document.owner_id == owner.id, Document.file_name == fname)
            ):
                db.add(
                    Document(
                        owner_id=owner.id,
                        property_id=doc_prop_id,
                        rental_contract_id=doc_contract_id,
                        uploaded_by=owner.id,
                        document_type=doc_type,
                        storage_path=spath,
                        file_name=fname,
                        file_size=fsize,
                        mime_type=mtype,
                        is_private=True,
                    )
                )

        if not db.scalar(
            select(Enquiry).where(Enquiry.property_id == rs_puram_house.id, Enquiry.user_id == tenant.id)
        ):
            db.add(
                Enquiry(
                    property_id=rs_puram_house.id,
                    user_id=tenant.id,
                    message="Looking for a long-term family rental starting next month.",
                    status="NEW",
                    adult_count=2,
                    child_count=1,
                    total_members=3,
                    occupancy_type="Family",
                    expected_move_in_date=date.today() + timedelta(days=20),
                )
            )

        # 6. Draft Sale Transaction & Agreement (unsigned, draft only)
        sale = db.scalar(
            select(SaleTransaction).where(
                SaleTransaction.property_id == omr_villa.id,
                SaleTransaction.buyer_id == buyer.id,
            )
        )
        if not sale:
            sale = SaleTransaction(
                property_id=omr_villa.id,
                seller_id=owner.id,
                buyer_id=buyer.id,
                agreed_sale_price=Decimal("12500000"),
                advance_amount=Decimal("500000"),
                balance_amount=Decimal("12000000"),
                transaction_status="DRAFT",
                registration_status="NOT_STARTED",
            )
            db.add(sale)
            db.flush()

        sale_ag = db.scalar(
            select(SaleAgreement).where(SaleAgreement.agreement_number == "DEMO-SALE-001")
        )
        sale_terms = {
            "agreed_sale_price": 12500000,
            "advance_amount": 500000,
            "balance_amount": 12000000,
            "handover_timeline": "45 days from registration",
        }
        if not sale_ag:
            db.add(
                SaleAgreement(
                    property_id=omr_villa.id,
                    seller_id=owner.id,
                    buyer_id=buyer.id,
                    agreement_number="DEMO-SALE-001",
                    agreement_status="DRAFT",
                    seller_signature_status="PENDING",
                    buyer_signature_status="PENDING",
                    structured_terms=sale_terms,
                )
            )
        else:
            sale_ag.agreement_status = "DRAFT"
            sale_ag.seller_signature_status = "PENDING"
            sale_ag.buyer_signature_status = "PENDING"
            sale_ag.structured_terms = sale_terms

        # 6b. End-to-End Purchase Workflow Demo Records (Idempotent)
        # Active purchase negotiation on OMR Garden Courtyard Villa
        pr_omr = db.scalar(
            select(PurchaseRequest).where(
                PurchaseRequest.property_id == omr_villa.id,
                PurchaseRequest.buyer_id == buyer.id,
            )
        )
        if not pr_omr:
            e1.status = "VISIT_ACCEPTED"
            pr_omr = PurchaseRequest(
                enquiry_id=e1.id,
                property_id=omr_villa.id,
                buyer_id=buyer.id,
                owner_id=owner.id,
                offered_price=Decimal("12100000"),
                current_agreed_price=Decimal("12400000"),
                payment_method="HOME_LOAN",
                expected_purchase_date=today + timedelta(days=45),
                buyer_message="Ready with pre-approved home loan sanction; offering INR 1.21 Cr.",
                status="NEGOTIATION",
            )
            db.add(pr_omr)
            db.flush()
            db.add_all(
                [
                    PurchaseNegotiation(
                        purchase_request_id=pr_omr.id,
                        proposed_by=buyer.id,
                        proposer_role="BUYER",
                        proposed_price=Decimal("12100000"),
                        message="Initial offer with 20% advance readiness.",
                        decision="COUNTER",
                    ),
                    PurchaseNegotiation(
                        purchase_request_id=pr_omr.id,
                        proposed_by=owner.id,
                        proposer_role="OWNER",
                        proposed_price=Decimal("12400000"),
                        message="Can close at INR 1.24 Cr including modular kitchen and covered parking.",
                        decision="COUNTER",
                    ),
                ]
            )

        # Completed historical purchase record linked to pre-seeded SOLD property
        pr_sold = db.scalar(
            select(PurchaseRequest).where(
                PurchaseRequest.property_id == sold_prop.id,
                PurchaseRequest.buyer_id == buyer.id,
            )
        )
        if not pr_sold:
            e_sold = db.scalar(
                select(Enquiry).where(Enquiry.property_id == sold_prop.id, Enquiry.user_id == buyer.id)
            )
            if not e_sold:
                e_sold = Enquiry(
                    property_id=sold_prop.id,
                    user_id=buyer.id,
                    message="Completed purchase enquiry for Saravanampatti Villa.",
                    status="VISIT_ACCEPTED",
                    visit_date=datetime.utcnow() - timedelta(days=60),
                )
                db.add(e_sold)
                db.flush()
            pr_sold = PurchaseRequest(
                enquiry_id=e_sold.id,
                property_id=sold_prop.id,
                buyer_id=buyer.id,
                owner_id=owner.id,
                offered_price=Decimal("19500000"),
                current_agreed_price=Decimal("19500000"),
                payment_method="FULL_PAYMENT",
                expected_purchase_date=today - timedelta(days=20),
                buyer_message="Full payment transfer ready upon Sub-Registrar scheduling.",
                status="TRANSACTION_COMPLETED",
            )
            db.add(pr_sold)
            db.flush()
            db.add(
                PurchaseTerms(
                    purchase_request_id=pr_sold.id,
                    version=1,
                    final_price=Decimal("19500000"),
                    advance_amount=Decimal("2500000"),
                    remaining_balance=Decimal("17000000"),
                    payment_method="FULL_PAYMENT",
                    payment_schedule="INR 25L advance after agreement signing; INR 1.70 Cr prior to registration.",
                    expected_registration_date=today - timedelta(days=25),
                    expected_possession_date=today - timedelta(days=18),
                    additional_terms="Includes clear title documents and original tax receipts.",
                    buyer_confirmed=True,
                    owner_confirmed=True,
                    buyer_confirmed_at=datetime.utcnow() - timedelta(days=45),
                    owner_confirmed_at=datetime.utcnow() - timedelta(days=45),
                    created_by=owner.id,
                )
            )
            db.add(
                RegistrationRecord(
                    purchase_request_id=pr_sold.id,
                    property_id=sold_prop.id,
                    sale_deed_status="EXECUTED",
                    appointment_date=today - timedelta(days=25),
                    registration_status="REGISTERED",
                    registration_office="Gandhipuram Sub-Registrar Office, Coimbatore",
                    registration_reference_number="SRO-CBE-2026-88412",
                    updated_by=owner.id,
                )
            )
            db.add(
                PossessionHandover(
                    purchase_request_id=pr_sold.id,
                    property_id=sold_prop.id,
                    owner_confirmed=True,
                    buyer_confirmed=True,
                    owner_confirmed_at=datetime.utcnow() - timedelta(days=18),
                    buyer_confirmed_at=datetime.utcnow() - timedelta(days=18),
                    handover_date=today - timedelta(days=18),
                    owner_remarks="Keys and original deed handed over.",
                    buyer_remarks="Property inspected and keys received.",
                    status="COMPLETED",
                )
            )

        # 7. Clean notifications (replace any legacy "demo" titles/messages)
        role_notifications = {
            owner.id: (
                "Portfolio workspace ready",
                "Your property listings, enquiries, and rental schedules are synced.",
                "SYSTEM",
            ),
            tenant.id: (
                "Rental agreement ready for review",
                "Please review your residential rental agreement terms for Velachery 2 BHK Parkview Apartment.",
                "AGREEMENT",
            ),
            buyer.id: (
                "Site visit scheduled",
                "Your visit for OMR Garden Courtyard Villa is scheduled. Check your enquiries tab for details.",
                "ENQUIRY",
            ),
        }
        for uid_val, (n_title, n_msg, n_type) in role_notifications.items():
            legacy = db.scalar(
                select(Notification).where(
                    Notification.user_id == uid_val,
                    Notification.reference_type == "DEMO",
                )
            )
            if legacy:
                legacy.title = n_title
                legacy.message = n_msg
                legacy.notification_type = n_type
                legacy.reference_type = "SYSTEM"
            elif not db.scalar(
                select(Notification).where(Notification.user_id == uid_val, Notification.title == n_title)
            ):
                db.add(
                    Notification(
                        user_id=uid_val,
                        title=n_title,
                        message=n_msg,
                        notification_type=n_type,
                        reference_type="SYSTEM",
                        reference_id=None,
                    )
                )

        # Extra contextual notifications for owner
        if not db.scalar(
            select(Notification).where(
                Notification.user_id == owner.id,
                Notification.title == "Rent payment awaiting verification",
            )
        ):
            db.add(
                Notification(
                    user_id=owner.id,
                    title="Rent payment awaiting verification",
                    message="Tenant submitted INR 32,000 (ref DEMO-RENT-PAYMENT-001) for verification.",
                    notification_type="PAYMENT",
                    reference_type="payment",
                    reference_id=p1.id,
                )
            )
        if not db.scalar(
            select(Notification).where(
                Notification.user_id == owner.id,
                Notification.reference_id == e_visit.id,
                Notification.reference_type == "visit",
            )
        ):
            db.add(
                Notification(
                    user_id=owner.id,
                    title="New property visit request",
                    message="Demo Buyer requested a visit for 3 BHK Premium Apartment in Indiranagar.",
                    notification_type="ENQUIRY",
                    reference_type="visit",
                    reference_id=e_visit.id,
                )
            )

        db.commit()
        print("Demo accounts and property portfolio setup complete.")
        print("Created users:", ", ".join(created_users) if created_users else "none (reused/verified existing)")
        print("Created new properties:", created_properties, "| Total catalog properties:", len(properties_by_title))
    finally:
        db.close()


if __name__ == "__main__":
    main()
