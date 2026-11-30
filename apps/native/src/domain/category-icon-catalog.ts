import type { TranslationKey } from "@/i18n/catalog";

interface RawCategoryIcon {
    readonly key: string;
    readonly labelKey: TranslationKey;
    readonly name: string;
}

interface RawCategoryIconGroup {
    readonly icons: readonly RawCategoryIcon[];
    readonly titleKey: TranslationKey;
}

const RAW_ICON_GROUPS: readonly RawCategoryIconGroup[] = [
    {
        icons: [
            { key: "Restaurant01", name: "restaurant-01", labelKey: "icons.name.restaurant" },
            { key: "Coffee02", name: "coffee-02", labelKey: "icons.name.coffee" },
            { key: "Hamburger01", name: "h-hamburger-01", labelKey: "icons.name.burger" },
            { key: "Pizza01", name: "p-pizza-01", labelKey: "icons.name.pizza" },
            { key: "BirthdayCake", name: "birthday-cake", labelKey: "icons.name.cake" },
            { key: "IceCream01", name: "ice-cream-01", labelKey: "icons.name.iceCream" },
            { key: "Dish01", name: "dish-01", labelKey: "icons.name.dish" },
            { key: "SoftDrink01", name: "soft-drink-01", labelKey: "icons.name.soda" },
            { key: "Drink", name: "drink", labelKey: "icons.name.drinks" },
            { key: "BubbleTea01", name: "b-bubble-tea-01", labelKey: "icons.name.bubbleTea" },
            { key: "Bread01", name: "bread-01", labelKey: "icons.name.bread" },
            { key: "EggFried", name: "egg-fried", labelKey: "icons.name.breakfast" },
            { key: "Apple", name: "apple", labelKey: "icons.name.fruit" },
            { key: "ChefHat", name: "chef-hat", labelKey: "icons.name.chef" },
            { key: "KitchenUtensils", name: "kitchen-utensils", labelKey: "icons.name.kitchen" },
            { key: "Noodles", name: "noodles", labelKey: "icons.name.noodles" },
            { key: "Sushi01", name: "sushi-01", labelKey: "icons.name.sushi" },
            { key: "Cheese", name: "c-cheese", labelKey: "icons.name.cheese" },
            { key: "Cupcake01", name: "cupcake-01", labelKey: "icons.name.cupcake" },
            { key: "TeaPod", name: "tea-pod", labelKey: "icons.name.tea" },
        ],
        titleKey: "icons.section.food",
    },
    {
        icons: [
            { key: "ShoppingCart01", name: "shopping-cart-01", labelKey: "icons.name.groceries" },
            { key: "ShoppingBag01", name: "shopping-bag-01", labelKey: "icons.name.shopping" },
            { key: "ShoppingBasket01", name: "shopping-basket-01", labelKey: "icons.name.basket" },
            { key: "Store01", name: "store-01", labelKey: "icons.name.store" },
            { key: "Gift", name: "gift", labelKey: "icons.name.gift" },
            { key: "GiftCard", name: "gift-card", labelKey: "icons.name.giftCard" },
            { key: "Dress01", name: "dress-01", labelKey: "icons.name.dress" },
            { key: "Shirt01", name: "shirt-01", labelKey: "icons.name.shirt" },
            { key: "TShirt", name: "t-shirt", labelKey: "icons.name.tShirt" },
            { key: "Hanger", name: "hanger", labelKey: "icons.name.clothes" },
            { key: "Sunglasses", name: "sunglasses", labelKey: "icons.name.sunglasses" },
            { key: "Watch01", name: "watch-01", labelKey: "icons.name.watch" },
            { key: "Diamond01", name: "diamond-01", labelKey: "icons.name.jewelry" },
            { key: "Perfume", name: "perfume", labelKey: "icons.name.perfume" },
            { key: "HandBag01", name: "hand-bag-01", labelKey: "icons.name.handbag" },
            { key: "SaleTag01", name: "sale-tag-01", labelKey: "icons.name.sale" },
            { key: "Coupon03", name: "coupon-03", labelKey: "icons.name.coupon" },
            { key: "RunningShoes", name: "running-shoes", labelKey: "icons.name.shoes" },
        ],
        titleKey: "icons.section.shopping",
    },
    {
        icons: [
            { key: "Car01", name: "car-01", labelKey: "icons.name.car" },
            { key: "Bus01", name: "bus-01", labelKey: "icons.name.bus" },
            { key: "Taxi", name: "taxi", labelKey: "icons.name.taxi" },
            { key: "Airplane01", name: "airplane-01", labelKey: "icons.name.flights" },
            { key: "Train01", name: "train-01", labelKey: "icons.name.train" },
            { key: "Bicycle01", name: "bicycle-01", labelKey: "icons.name.bike" },
            { key: "Motorbike01", name: "motorbike-01", labelKey: "icons.name.motorbike" },
            { key: "Scooter01", name: "scooter-01", labelKey: "icons.name.scooter" },
            { key: "CargoShip", name: "cargo-ship", labelKey: "icons.name.shipping" },
            { key: "Fuel01", name: "fuel-01", labelKey: "icons.name.fuel" },
            { key: "FuelStation", name: "fuel-station", labelKey: "icons.name.gasStation" },
            { key: "ParkingAreaSquare", name: "parking-area-square", labelKey: "icons.name.parking" },
            { key: "Road01", name: "road-01", labelKey: "icons.name.tolls" },
            { key: "Luggage01", name: "luggage-01", labelKey: "icons.name.luggage" },
            { key: "Beach02", name: "beach-02", labelKey: "icons.name.beach" },
            { key: "Mountain", name: "mountain", labelKey: "icons.name.mountain" },
            { key: "Tent", name: "tent", labelKey: "icons.name.camping" },
            { key: "Compass01", name: "compass-01", labelKey: "icons.name.compass" },
            { key: "Location01", name: "location-01", labelKey: "icons.name.places" },
            { key: "Globe", name: "globe", labelKey: "icons.name.travel" },
        ],
        titleKey: "icons.section.transport",
    },
    {
        icons: [
            { key: "Home01", name: "home-01", labelKey: "icons.name.home" },
            { key: "Sofa01", name: "sofa-01", labelKey: "icons.name.furniture" },
            { key: "BedSingle01", name: "bed-single-01", labelKey: "icons.name.bed" },
            { key: "Bathtub01", name: "bathtub-01", labelKey: "icons.name.bath" },
            { key: "Door01", name: "d-door-01", labelKey: "icons.name.door" },
            { key: "Key01", name: "key-01", labelKey: "icons.name.rent" },
            { key: "Lamp01", name: "lamp-01", labelKey: "icons.name.lamp" },
            { key: "Flash", name: "flash", labelKey: "icons.name.electricity" },
            { key: "ElectricPlugs", name: "electric-plugs", labelKey: "icons.name.plugs" },
            { key: "Energy", name: "energy", labelKey: "icons.name.energy" },
            { key: "Wifi01", name: "wifi-01", labelKey: "icons.name.internet" },
            { key: "GasPipe", name: "gas-pipe", labelKey: "icons.name.gas" },
            { key: "Tap01", name: "tap-01", labelKey: "icons.name.water" },
            { key: "Toilet01", name: "toilet-01", labelKey: "icons.name.toilet" },
            { key: "Fridge", name: "f-fridge", labelKey: "icons.name.fridge" },
            { key: "GasStove", name: "g-gas-stove", labelKey: "icons.name.stove" },
            { key: "Tools", name: "tools", labelKey: "icons.name.tools" },
            { key: "Wrench01", name: "wrench-01", labelKey: "icons.name.repairs" },
            { key: "PaintBrush01", name: "paint-brush-01", labelKey: "icons.name.painting" },
            { key: "Plant01", name: "plant-01", labelKey: "icons.name.plant" },
            { key: "Tree01", name: "tree-01", labelKey: "icons.name.garden" },
            { key: "FlowerPot", name: "flower-pot", labelKey: "icons.name.flowers" },
        ],
        titleKey: "icons.section.home",
    },
    {
        icons: [
            { key: "Health", name: "health", labelKey: "icons.name.health" },
            { key: "Stethoscope02", name: "stethoscope-02", labelKey: "icons.name.doctor" },
            { key: "FirstAidKit", name: "first-aid-kit", labelKey: "icons.name.firstAid" },
            { key: "Medicine01", name: "medicine-01", labelKey: "icons.name.medicine" },
            { key: "Pill", name: "pill", labelKey: "icons.name.pills" },
            { key: "Injection", name: "injection", labelKey: "icons.name.vaccines" },
            { key: "DentalTooth", name: "dental-tooth", labelKey: "icons.name.dentist" },
            { key: "Eye", name: "eye", labelKey: "icons.name.eyeCare" },
            { key: "Brain", name: "brain", labelKey: "icons.name.therapy" },
            { key: "Dumbbell01", name: "dumbbell-01", labelKey: "icons.name.weights" },
            { key: "EquipmentGym01", name: "equipment-gym-01", labelKey: "icons.name.gym" },
            { key: "Yoga01", name: "yoga-01", labelKey: "icons.name.yoga" },
            { key: "Swimming", name: "swimming", labelKey: "icons.name.swimming" },
            { key: "Basketball01", name: "basketball-01", labelKey: "icons.name.basketball" },
            { key: "Football", name: "football", labelKey: "icons.name.football" },
            { key: "TennisBall", name: "tennis-ball", labelKey: "icons.name.tennis" },
            { key: "BoxingGlove01", name: "boxing-glove-01", labelKey: "icons.name.boxing" },
            { key: "HeartCheck", name: "heart-check", labelKey: "icons.name.heart" },
            { key: "Bone01", name: "bone-01", labelKey: "icons.name.bones" },
            { key: "HairDryer", name: "hair-dryer", labelKey: "icons.name.hair" },
        ],
        titleKey: "icons.section.health",
    },
    {
        icons: [
            { key: "FilmRoll01", name: "film-roll-01", labelKey: "icons.name.film" },
            { key: "Film01", name: "film-01", labelKey: "icons.name.movies" },
            { key: "Video01", name: "video-01", labelKey: "icons.name.video" },
            { key: "Tv01", name: "tv-01", labelKey: "icons.name.tv" },
            { key: "MusicNote01", name: "music-note-01", labelKey: "icons.name.music" },
            { key: "Headphones", name: "headphones", labelKey: "icons.name.headphones" },
            { key: "GameController01", name: "game-controller-01", labelKey: "icons.name.games" },
            { key: "Joystick01", name: "joystick-01", labelKey: "icons.name.arcade" },
            { key: "Console", name: "console", labelKey: "icons.name.console" },
            { key: "Puzzle", name: "puzzle", labelKey: "icons.name.puzzle" },
            { key: "Book01", name: "book-01", labelKey: "icons.name.books" },
            { key: "BookOpen01", name: "book-open-01", labelKey: "icons.name.reading" },
            { key: "Camera02", name: "camera-02", labelKey: "icons.name.photos" },
            { key: "Mic01", name: "mic-01", labelKey: "icons.name.mic" },
            { key: "Ticket01", name: "ticket-01", labelKey: "icons.name.tickets" },
            { key: "Dart", name: "dart", labelKey: "icons.name.darts" },
            { key: "Party", name: "p-party", labelKey: "icons.name.party" },
            { key: "Clapping01", name: "clapping-01", labelKey: "icons.name.shows" },
            { key: "PaintBoard", name: "p-paint-board", labelKey: "icons.name.art" },
        ],
        titleKey: "icons.section.leisure",
    },
    {
        icons: [
            { key: "MoneyBag01", name: "money-bag-01", labelKey: "icons.name.money" },
            { key: "Wallet01", name: "wallet-01", labelKey: "icons.name.wallet" },
            { key: "Coins01", name: "coins-01", labelKey: "icons.name.coins" },
            { key: "Cashback", name: "cashback", labelKey: "icons.name.cashback" },
            { key: "Tips", name: "tips", labelKey: "icons.name.tips" },
            { key: "Savings", name: "savings", labelKey: "icons.name.savings" },
            { key: "PiggyBank", name: "p-piggy-bank", labelKey: "icons.name.piggyBank" },
            { key: "Bank", name: "b-bank", labelKey: "icons.name.bank" },
            { key: "CreditCard", name: "credit-card", labelKey: "icons.name.card" },
            { key: "Invoice01", name: "invoice-01", labelKey: "icons.name.bills" },
            { key: "Taxes", name: "t-taxes", labelKey: "icons.name.taxes" },
            { key: "PercentCircle", name: "percent-circle", labelKey: "icons.name.interest" },
            { key: "ChartUp", name: "chart-up", labelKey: "icons.name.growth" },
            { key: "AnalyticsUp", name: "analytics-up", labelKey: "icons.name.investments" },
            { key: "Briefcase01", name: "briefcase-01", labelKey: "icons.name.work" },
            { key: "Laptop", name: "laptop", labelKey: "icons.name.laptop" },
            { key: "Developer", name: "developer", labelKey: "icons.name.software" },
            { key: "Building01", name: "building-01", labelKey: "icons.name.office" },
            { key: "Target01", name: "target-01", labelKey: "icons.name.goals" },
            { key: "Agreement01", name: "agreement-01", labelKey: "icons.name.deals" },
            { key: "Calculator01", name: "calculator-01", labelKey: "icons.name.budget" },
            { key: "Safe", name: "safe", labelKey: "icons.name.safe" },
            { key: "MoneyReceive01", name: "money-receive-01", labelKey: "icons.name.income" },
            { key: "MoneySend01", name: "money-send-01", labelKey: "icons.name.transfers" },
        ],
        titleKey: "icons.section.money",
    },
    {
        icons: [
            { key: "Kid", name: "kid", labelKey: "icons.name.kids" },
            { key: "BabyBed01", name: "baby-bed-01", labelKey: "icons.name.baby" },
            { key: "Mortarboard01", name: "mortarboard-01", labelKey: "icons.name.school" },
            { key: "GraduationScroll", name: "graduation-scroll", labelKey: "icons.name.diploma" },
            { key: "PencilEdit01", name: "pencil-edit-01", labelKey: "icons.name.supplies" },
            { key: "Shield01", name: "shield-01", labelKey: "icons.name.insurance" },
            { key: "Umbrella", name: "umbrella", labelKey: "icons.name.umbrella" },
            { key: "Repeat", name: "repeat", labelKey: "icons.name.subscriptions" },
            { key: "Exchange01", name: "exchange-01", labelKey: "icons.name.exchange" },
            { key: "Calendar01", name: "calendar-01", labelKey: "icons.name.calendar" },
            { key: "Clock01", name: "clock-01", labelKey: "icons.name.time" },
            { key: "Mail01", name: "mail-01", labelKey: "icons.name.mail" },
            { key: "Fire", name: "fire", labelKey: "icons.name.hot" },
            { key: "Star", name: "star", labelKey: "icons.name.star" },
            { key: "Favourite", name: "favourite", labelKey: "icons.name.love" },
            { key: "BalanceScale", name: "balance-scale", labelKey: "icons.name.legal" },
            { key: "Church", name: "c-church", labelKey: "icons.name.church" },
            { key: "AlAqsaMosque", name: "al-aqsa-mosque", labelKey: "icons.name.mosque" },
            { key: "Earth", name: "earth", labelKey: "icons.name.world" },
            { key: "Leaf01", name: "leaf-01", labelKey: "icons.name.nature" },
        ],
        titleKey: "icons.section.life",
    },
];

/** Synonyms only: an icon's own name tokens always match implicitly. */
const KEYWORDS_BY_NAME = new Map<string, readonly string[]>([
    ["agreement-01", ["contract", "document", "deal", "signature"]],
    ["airplane-01", ["flight", "plane", "travel", "trip"]],
    ["al-aqsa-mosque", ["mosque", "religion", "islam", "worship"]],
    ["analytics-up", ["investment", "stocks", "growth", "chart"]],
    ["apple", ["fruit", "healthy", "food"]],
    ["b-bank", ["banking", "finance", "institution", "interest"]],
    ["b-bubble-tea-01", ["boba", "beverage", "drink"]],
    ["baby-bed-01", ["crib", "baby", "nursery", "child"]],
    ["balance-scale", ["legal", "justice", "law", "lawyer"]],
    ["basketball-01", ["sport", "ball", "game"]],
    ["bathtub-01", ["bath", "bathroom", "shower"]],
    ["beach-02", ["vacation", "holiday", "palm", "summer"]],
    ["bed-single-01", ["bedroom", "sleep", "furniture"]],
    ["bicycle-01", ["bike", "cycling", "ride"]],
    ["birthday-cake", ["dessert", "party", "celebration", "sweet"]],
    ["bone-01", ["pet", "dog", "animal", "vet"]],
    ["book-01", ["reading", "library", "study"]],
    ["book-open-01", ["reading", "library", "study"]],
    ["boxing-glove-01", ["boxing", "sport", "fight", "gym"]],
    ["brain", ["mind", "mental", "psychology", "therapy"]],
    ["bread-01", ["bakery", "loaf", "toast", "food"]],
    ["briefcase-01", ["work", "job", "business", "office"]],
    ["building-01", ["office", "business", "company", "city"]],
    ["bus-01", ["transit", "public transport", "commute"]],
    ["c-cheese", ["dairy", "food"]],
    ["c-church", ["religion", "worship", "faith", "donation"]],
    ["calculator-01", ["math", "accounting", "budget", "finance"]],
    ["calendar-01", ["date", "schedule", "event", "planner"]],
    ["camera-02", ["photo", "photography", "picture"]],
    ["car-01", ["vehicle", "drive", "auto", "automobile"]],
    ["cargo-ship", ["boat", "ferry", "sea", "shipping"]],
    ["cashback", ["refund", "money back", "return", "rebate"]],
    ["chart-up", ["investment", "stocks", "growth", "profit"]],
    ["chef-hat", ["cooking", "kitchen", "chef", "restaurant"]],
    ["clapping-01", ["clapperboard", "movie", "action", "applause"]],
    ["clock-01", ["time", "hour", "schedule", "deadline"]],
    ["coffee-02", ["cafe", "drink", "cup", "espresso", "tea"]],
    ["coins-01", ["money", "cash", "change", "tips"]],
    ["compass-01", ["navigation", "direction", "explore"]],
    ["console", ["gaming", "videogames", "play"]],
    ["coupon-03", ["voucher", "discount", "deal"]],
    ["credit-card", ["payment", "debit", "visa", "mastercard"]],
    ["cupcake-01", ["dessert", "muffin", "sweet", "bakery"]],
    ["d-door-01", ["entrance", "house"]],
    ["dart", ["target", "game", "goal", "bullseye"]],
    ["dental-tooth", ["dentist", "teeth", "dental"]],
    ["developer", ["programming", "code", "freelance", "work"]],
    ["diamond-01", ["jewelry", "gem", "luxury", "ring"]],
    ["dish-01", ["plate", "meal", "food", "dinner", "serving"]],
    ["dress-01", ["fashion", "clothes", "clothing", "wardrobe"]],
    ["drink", ["beverage", "cocktail", "glass", "bar", "alcohol"]],
    ["dumbbell-01", ["gym", "workout", "fitness", "weights", "exercise"]],
    ["earth", ["planet", "world", "globe", "environment"]],
    ["egg-fried", ["breakfast", "food", "cooking"]],
    ["electric-plugs", ["plug", "socket", "power", "electricity"]],
    ["energy", ["power", "electricity", "utilities"]],
    ["equipment-gym-01", ["gym", "workout", "fitness", "machine"]],
    ["exchange-01", ["swap", "transfer", "convert", "currency"]],
    ["eye", ["vision", "optometry", "glasses", "sight"]],
    ["f-fridge", ["refrigerator", "kitchen", "appliance"]],
    ["favourite", ["heart", "love", "like", "favorite"]],
    ["film-01", ["movie", "cinema", "entertainment"]],
    ["film-roll-01", ["movie", "cinema", "entertainment"]],
    ["fire", ["flame", "hot", "heat", "trending"]],
    ["first-aid-kit", ["medical", "emergency", "medicine", "health"]],
    ["flash", ["bolt", "lightning", "electric", "electricity", "power", "energy", "utilities"]],
    ["flower-pot", ["garden", "plant", "decoration"]],
    ["football", ["soccer", "sport", "ball", "game"]],
    ["fuel-01", ["gas", "gasoline", "petrol", "station"]],
    ["fuel-station", ["gas", "gasoline", "petrol", "pump"]],
    ["g-gas-stove", ["stove", "cooking", "kitchen", "appliance"]],
    ["game-controller-01", ["gaming", "videogames", "console", "play"]],
    ["gas-pipe", ["gas", "utilities", "pipeline"]],
    ["gift", ["present", "box", "birthday", "surprise"]],
    ["gift-card", ["voucher", "coupon", "present"]],
    ["globe", ["world", "earth", "international", "travel"]],
    ["graduation-scroll", ["education", "diploma", "degree", "school"]],
    ["h-hamburger-01", ["burger", "fast food", "food"]],
    ["hair-dryer", ["hair", "salon", "grooming", "beauty"]],
    ["hand-bag-01", ["purse", "bag", "fashion", "accessories"]],
    ["hanger", ["clothes", "closet", "wardrobe", "laundry"]],
    ["headphones", ["music", "audio", "listening"]],
    ["health", ["heart", "pulse", "medical", "wellness"]],
    ["heart-check", ["health", "cardio", "checkup", "love"]],
    ["home-01", ["house", "rent", "mortgage", "property"]],
    ["ice-cream-01", ["dessert", "sweet", "gelato"]],
    ["injection", ["syringe", "vaccine", "shot", "medical"]],
    ["invoice-01", ["bill", "receipt", "taxes", "document"]],
    ["joystick-01", ["gaming", "arcade", "videogames"]],
    ["key-01", ["lock", "house", "access", "rent"]],
    ["kid", ["child", "children", "family", "baby"]],
    ["kitchen-utensils", ["cooking", "cutlery", "fork", "spoon"]],
    ["lamp-01", ["light", "furniture", "lighting"]],
    ["laptop", ["computer", "work", "freelance", "tech"]],
    ["leaf-01", ["nature", "eco", "green", "environment"]],
    ["location-01", ["pin", "map", "place", "gps"]],
    ["luggage-01", ["suitcase", "baggage", "travel", "trip"]],
    ["mail-01", ["email", "letter", "envelope", "post"]],
    ["medicine-01", ["pills", "drugs", "pharmacy", "medication"]],
    ["mic-01", ["microphone", "podcast", "karaoke", "audio"]],
    ["money-bag-01", ["cash", "salary", "paycheck", "income", "wealth"]],
    ["money-receive-01", ["income", "payment", "deposit", "receive"]],
    ["money-send-01", ["payment", "transfer", "send", "expense"]],
    ["mortarboard-01", ["education", "graduation", "school", "university", "student"]],
    ["motorbike-01", ["motorcycle", "bike"]],
    ["mountain", ["hiking", "outdoors", "nature", "adventure"]],
    ["music-note-01", ["song", "audio", "concert"]],
    ["noodles", ["ramen", "pasta", "food", "asian"]],
    ["p-paint-board", ["art", "painting", "palette", "hobby"]],
    ["p-party", ["celebration", "confetti", "event", "fun"]],
    ["p-piggy-bank", ["savings", "money", "save", "deposit"]],
    ["p-pizza-01", ["food", "slice", "italian"]],
    ["paint-brush-01", ["paint", "decorate", "renovation", "art"]],
    ["parking-area-square", ["park", "garage", "car"]],
    ["pencil-edit-01", ["writing", "edit", "school", "stationery"]],
    ["percent-circle", ["interest", "percentage", "discount", "rate"]],
    ["perfume", ["fragrance", "cologne", "beauty", "cosmetics"]],
    ["pill", ["medicine", "capsule", "pharmacy", "medication"]],
    ["plant-01", ["garden", "green", "nature", "flower"]],
    ["puzzle", ["game", "hobby", "pieces"]],
    ["repeat", ["subscription", "recurring", "loop", "renewal"]],
    ["restaurant-01", ["dining", "eat", "food", "meal"]],
    ["road-01", ["highway", "street", "route"]],
    ["running-shoes", ["sneakers", "shoes", "footwear", "sport"]],
    ["safe", ["vault", "security", "money", "deposit"]],
    ["sale-tag-01", ["discount", "price", "offer", "deal", "label"]],
    ["savings", ["piggy bank", "money", "save", "deposit"]],
    ["scooter-01", ["moped", "ride"]],
    ["shield-01", ["insurance", "protection", "security", "safety"]],
    ["shirt-01", ["clothes", "clothing", "fashion", "top"]],
    ["shopping-bag-01", ["purchase", "buy", "retail", "store"]],
    ["shopping-basket-01", ["groceries", "market", "buy"]],
    ["shopping-cart-01", ["groceries", "market", "buy", "trolley"]],
    ["sofa-01", ["couch", "furniture", "living room"]],
    ["soft-drink-01", ["soda", "beverage", "juice"]],
    ["star", ["favorite", "rating", "bookmark"]],
    ["stethoscope-02", ["doctor", "medical", "checkup", "clinic"]],
    ["store-01", ["shop", "storefront", "retail", "market", "business"]],
    ["sunglasses", ["glasses", "accessories", "summer"]],
    ["sushi-01", ["japanese", "food", "fish"]],
    ["swimming", ["pool", "swim", "sport", "water"]],
    ["t-shirt", ["clothes", "clothing", "casual", "fashion"]],
    ["t-taxes", ["tax", "government", "finance"]],
    ["tap-01", ["water", "faucet", "plumbing", "utilities"]],
    ["target-01", ["goal", "bonus", "aim", "objective"]],
    ["taxi", ["cab", "ride"]],
    ["tea-pod", ["teapot", "kettle", "drink", "brew"]],
    ["tennis-ball", ["sport", "ball", "game"]],
    ["tent", ["camping", "outdoors", "adventure"]],
    ["ticket-01", ["event", "cinema", "concert", "admission"]],
    ["tips", ["gratuity", "money", "hand", "coin"]],
    ["toilet-01", ["bathroom", "wc", "restroom"]],
    ["tools", ["repair", "fix", "maintenance", "hardware"]],
    ["train-01", ["railway", "metro", "subway", "commute"]],
    ["tree-01", ["garden", "nature", "park"]],
    ["tv-01", ["television", "streaming", "screen"]],
    ["umbrella", ["rain", "insurance", "protection", "weather"]],
    ["video-01", ["movie", "recording", "camera"]],
    ["wallet-01", ["money", "cash", "purse", "payment"]],
    ["watch-01", ["time", "wrist", "accessories"]],
    ["wifi-01", ["internet", "network", "connection", "router"]],
    ["wrench-01", ["repair", "fix", "maintenance", "tool"]],
    ["yoga-01", ["meditation", "wellness", "stretch", "exercise"]],
]);

const ICON_LABEL_KEYS = new Map<string, TranslationKey>(
    RAW_ICON_GROUPS.flatMap((group) => group.icons.map((icon): [string, TranslationKey] => [icon.key, icon.labelKey]))
);

export function categoryIconLabelKey(key: string): TranslationKey | undefined {
    return ICON_LABEL_KEYS.get(key);
}

export interface CategoryIconGroup {
    keys: readonly string[];
    titleKey: TranslationKey;
}

export const CATEGORY_ICON_GROUPS: readonly CategoryIconGroup[] = RAW_ICON_GROUPS.map((group) => ({
    keys: group.icons.map((icon) => icon.key),
    titleKey: group.titleKey,
}));

export interface CategoryEmojiGroup {
    emoji: readonly string[];
    titleKey: TranslationKey;
}

/** Variation selectors are preserved verbatim. */
export const CATEGORY_EMOJI_GROUPS: readonly CategoryEmojiGroup[] = [
    {
        emoji: ["🍎", "🍞", "🥐", "🍔", "🍕", "🌮", "🍣", "🥗", "🍜", "🍦", "🍰", "☕️", "🍺", "🍷", "🥤", "🛒"],
        titleKey: "icons.section.food",
    },
    {
        emoji: ["🛍️", "👕", "👗", "👟", "👜", "💄", "💍", "🎁", "📦", "🧾"],
        titleKey: "icons.section.shopping",
    },
    {
        emoji: ["🚗", "🚕", "🚌", "🚆", "🚲", "🛵", "✈️", "⛽️", "🅿️", "🚢", "🧳", "🗺️", "🏖️", "🏝️", "🎒"],
        titleKey: "icons.section.transport",
    },
    {
        emoji: ["🏠", "🏡", "🔑", "🛋️", "🛏️", "🚿", "🧹", "🧺", "💡", "🔌", "🔥", "💧", "📶", "🛠️", "🪴"],
        titleKey: "icons.section.home",
    },
    {
        emoji: ["💊", "🩺", "🏥", "🦷", "👓", "🧘", "🏋️", "🏃", "⚽️", "🚴", "🧴", "💇"],
        titleKey: "icons.section.health",
    },
    {
        emoji: ["🎬", "🎮", "🎧", "🎵", "📚", "🎨", "🎤", "🎭", "📺", "🎲", "🎪", "📸"],
        titleKey: "icons.section.leisure",
    },
    {
        emoji: ["💰", "💵", "💳", "🏦", "📈", "📉", "💼", "🧑‍💻", "🏢", "🧮", "🪙", "🤝", "📊", "🎓", "✏️", "🏫"],
        titleKey: "icons.section.money",
    },
    {
        emoji: ["🐶", "🐱", "🐾", "👶", "👨‍👩‍👧", "❤️", "🎉", "🎂", "⭐️", "🌍", "☂️", "🔔", "📱", "💻", "✉️", "❓"],
        titleKey: "icons.section.life",
    },
];

interface IconMatchEntry {
    readonly key: string;
    readonly normalizedTerms: readonly string[];
}

function normalizeToken(value: string): string {
    return value
        .normalize("NFD")
        .replaceAll(/\p{Diacritic}/gu, "")
        .toLowerCase();
}

const ICON_MATCH_ENTRIES: readonly IconMatchEntry[] = RAW_ICON_GROUPS.flatMap((group) =>
    group.icons.map((icon) => {
        const nameTokens = icon.name.split("-");
        const keywords = KEYWORDS_BY_NAME.get(icon.name) ?? [];
        return {
            key: icon.key,
            normalizedTerms: [...nameTokens, ...keywords].map(normalizeToken),
        };
    })
);

/** Mirrors Swift `CategoryIconCatalog.icons(matching:)`, case- and diacritic-insensitive. */
export function iconKeysMatching(query: string, labelFor?: (key: string) => string): string[] {
    const needle = query.trim() === "" ? "" : normalizeToken(query.trim());
    const seen = new Set<string>();
    const result: string[] = [];

    for (const entry of ICON_MATCH_ENTRIES) {
        const label = labelFor?.(entry.key) ?? "";
        const isMatch =
            needle === "" ||
            entry.normalizedTerms.some((term) => term.includes(needle)) ||
            (label !== "" && normalizeToken(label).includes(needle));
        if (isMatch && !seen.has(entry.key)) {
            seen.add(entry.key);
            result.push(entry.key);
        }
    }

    return result;
}
