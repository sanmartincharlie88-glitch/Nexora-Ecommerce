package com.nexora.seed;

import com.nexora.product.ProductStatus;

import java.util.ArrayList;
import java.util.List;

/**
 * Static demonstration catalogue used only by {@link DevDataSeeder}. Brands are fictional and every image is a
 * branding-free Unsplash photo, so the demo store does not imply any affiliation with real companies.
 */
final class DemoCatalog {

    private DemoCatalog() {
    }

    record CategorySeed(String key, String name, String parentKey, String description, String imageId) {
    }

    record ProductSeed(String sku, String name, String categoryKey, String brand, String price, String discountPrice,
            Stock stock, boolean featured, ProductStatus status, String shortDescription, String description,
            List<String> imageIds, List<String[]> specs) {
    }

    /** Desired end state of a product's stock after the simulated sales history. */
    enum Stock {
        HEALTHY, LOW, OUT
    }

    static String imageUrl(String unsplashId, int width) {
        return "https://images.unsplash.com/photo-" + unsplashId + "?auto=format&fit=crop&w=" + width + "&q=80";
    }

    static final List<CategorySeed> CATEGORIES = List.of(
            new CategorySeed("electronics", "Electronics", null,
                    "Thoughtfully engineered audio, wearables and desk gear.", "1546435770-a3e426bf472b"),
            new CategorySeed("audio", "Audio", "electronics",
                    "Headphones and earbuds tuned for long listening sessions.", "1505740420928-5e560c06d30e"),
            new CategorySeed("wearables", "Watches & Wearables", "electronics",
                    "Smartwatches and timepieces for every wrist.", "1523275335684-37898b6baf30"),
            new CategorySeed("workspace", "Workspace", "electronics",
                    "Keyboards and accessories for a better desk setup.", "1595225476474-87563907a212"),
            new CategorySeed("home", "Home & Living", null,
                    "Furniture, lighting and decor for calm, considered spaces.", "1524758631624-e2822e304c36"),
            new CategorySeed("furniture", "Furniture", "home",
                    "Seating and pieces built to last.", "1555041469-a586c61ea9bc"),
            new CategorySeed("lighting", "Lighting & Decor", "home",
                    "Lamps, pendants and finishing touches.", "1513506003901-1e6a229e2d15"),
            new CategorySeed("kitchen", "Kitchen & Dining", null,
                    "Ceramics and tableware for everyday rituals.", "1556911220-bff31c812dba"),
            new CategorySeed("fashion", "Fashion", null,
                    "Wardrobe essentials, outerwear and footwear.", "1490481651871-ab68de25d43d"),
            new CategorySeed("accessories", "Bags & Accessories", null,
                    "Bags, eyewear and jewellery.", "1553062407-98eeb64c6a62"),
            new CategorySeed("beauty", "Beauty & Care", null,
                    "Clean skincare and beauty tools.", "1612817288484-6f916006741a"),
            new CategorySeed("fitness", "Fitness", null,
                    "Training gear for home and gym.", "1571019613454-1cb2f99b2d8b"));

    static final List<ProductSeed> PRODUCTS = new ArrayList<>();

    private static void add(String sku, String name, String category, String brand, String price, String discount,
            Stock stock, boolean featured, String shortDescription, String description, List<String> images,
            String... specs) {
        add(sku, name, category, brand, price, discount, stock, featured, ProductStatus.PUBLISHED, shortDescription,
                description, images, specs);
    }

    private static void add(String sku, String name, String category, String brand, String price, String discount,
            Stock stock, boolean featured, ProductStatus status, String shortDescription, String description,
            List<String> images, String... specs) {
        List<String[]> pairs = new ArrayList<>();
        for (int i = 0; i + 1 < specs.length; i += 2) {
            pairs.add(new String[] {specs[i], specs[i + 1]});
        }
        PRODUCTS.add(new ProductSeed(sku, name, category, brand, price, discount, stock, featured, status,
                shortDescription, description, images, pairs));
    }

    static {
        // ---- Audio
        add("AUD-1001", "Aria Wireless Over-Ear Headphones", "audio", "Sora Audio", "199.00", "159.00", Stock.HEALTHY, true,
                "Adaptive noise cancelling with 40-hour battery life.",
                "Aria pairs adaptive noise cancelling with custom 40 mm drivers for a warm, detailed sound. Memory-foam "
                        + "ear cushions and a lightweight headband keep long sessions comfortable, and a 10-minute charge "
                        + "adds five hours of playback.",
                List.of("1505740420928-5e560c06d30e"),
                "Connectivity", "Bluetooth 5.3, multipoint", "Battery life", "Up to 40 hours", "Drivers", "40 mm dynamic",
                "Weight", "265 g");
        add("AUD-1002", "Studio Monitor Headphones", "audio", "Sora Audio", "149.00", null, Stock.HEALTHY, false,
                "Flat, accurate response for mixing and critical listening.",
                "Designed for producers and audiophiles, these closed-back monitors deliver a neutral frequency response "
                        + "with tight bass and clear mids. A detachable cable and swivelling ear cups make them easy to "
                        + "pack and service.",
                List.of("1583394838336-acd977736f90", "1546435770-a3e426bf472b"),
                "Type", "Closed-back, over-ear", "Impedance", "38 ohm", "Frequency response", "15 Hz - 28 kHz",
                "Cable", "Detachable 3 m coiled");
        add("AUD-1003", "Pulse Wired Headphones", "audio", "Sora Audio", "59.00", null, Stock.HEALTHY, false,
                "Everyday wired headphones with an in-line microphone.",
                "Pulse keeps things simple: a foldable frame, plush cushions and a tangle-resistant cable with an in-line "
                        + "remote for calls and music. No pairing, no charging, just plug in and listen.",
                List.of("1572536147248-ac59a8abfa4b"),
                "Connector", "3.5 mm", "Microphone", "In-line with remote", "Weight", "190 g");
        add("AUD-1004", "Halo True Wireless Earbuds", "audio", "Sora Audio", "89.00", "74.00", Stock.HEALTHY, true,
                "Pocket-sized earbuds with a 24-hour charging case.",
                "Halo earbuds fit securely with three sizes of silicone tips and deliver rich sound with low-latency "
                        + "mode for video. The compact case provides four full charges and supports USB-C fast charging.",
                List.of("1606220588913-b3aacb4d2f46"),
                "Battery life", "6 h (24 h with case)", "Water resistance", "IPX4", "Charging", "USB-C",
                "Connectivity", "Bluetooth 5.3");
        add("AUD-1005", "Orbit Lightweight Headphones", "audio", "Sora Audio", "79.00", null, Stock.HEALTHY, false,
                "Featherweight on-ear headphones in brushed aluminium.",
                "Orbit's aluminium frame weighs just 160 g, making it the headphone you forget you are wearing. Soft "
                        + "protein-leather pads and a balanced tuning suit podcasts and playlists alike.",
                List.of("1484704849700-f032a568e944"),
                "Type", "On-ear", "Weight", "160 g", "Connector", "3.5 mm");
        add("AUD-1006", "Noir Closed-Back Headphones", "audio", "Sora Audio", "229.00", null, Stock.LOW, false,
                "Premium closed-back headphones with planar clarity.",
                "Noir combines a sealed acoustic chamber with large planar drivers for exceptional detail and isolation. "
                        + "Hand-finished in matte black with replaceable lambskin pads.",
                List.of("1585298723682-7115561c51b7"),
                "Drivers", "Planar magnetic", "Impedance", "32 ohm", "Weight", "340 g", "Warranty", "2 years");

        // ---- Wearables
        add("WRB-2001", "Pace Smartwatch", "wearables", "Kova", "249.00", null, Stock.HEALTHY, true,
                "Health tracking, GPS and a seven-day battery.",
                "Pace tracks heart rate, sleep and more than 60 workout types with built-in GPS. The bright always-on "
                        + "display is readable in full sun, and the battery lasts a full week between charges.",
                List.of("1523275335684-37898b6baf30"),
                "Display", "1.4\" AMOLED, always-on", "Battery life", "Up to 7 days", "Water resistance", "5 ATM",
                "Sensors", "Heart rate, SpO2, GPS");
        add("WRB-2002", "Meridian Automatic Watch", "wearables", "Halden", "329.00", null, Stock.HEALTHY, false,
                "Self-winding automatic movement with a sapphire crystal.",
                "Meridian is powered by a self-winding automatic movement with a 40-hour power reserve, visible through "
                        + "the exhibition case back. Paired with a quick-release strap for easy changes.",
                List.of("1585123334904-845d60e97b29"),
                "Movement", "Automatic, 40 h reserve", "Case", "40 mm stainless steel", "Crystal", "Sapphire",
                "Water resistance", "10 ATM");
        add("WRB-2003", "Rosé Minimalist Watch", "wearables", "Halden", "179.00", "149.00", Stock.HEALTHY, false,
                "A slim, minimalist watch with a rose-gold finish.",
                "Clean dial, slim 7 mm case and a soft leather strap: the Rosé is an understated everyday watch that "
                        + "pairs with everything.",
                List.of("1593998066526-65fcab3021a2"),
                "Movement", "Quartz", "Case", "36 mm, 7 mm thin", "Strap", "Italian leather");

        // ---- Workspace
        add("WSP-3001", "Low-Profile Mechanical Keyboard", "workspace", "Northfield", "129.00", null, Stock.HEALTHY, true,
                "Compact 75% layout with hot-swappable switches.",
                "A compact, aluminium-framed keyboard with tactile low-profile switches, wireless and wired modes, and "
                        + "a battery that lasts weeks. Hot-swappable sockets let you change switches without soldering.",
                List.of("1618384887929-16ec33fab9ef"),
                "Layout", "75%, 84 keys", "Switches", "Low-profile tactile, hot-swap", "Connectivity",
                "Bluetooth + USB-C", "Battery", "4000 mAh");
        add("WSP-3002", "Retro Colour Mechanical Keyboard", "workspace", "Northfield", "149.00", null, Stock.HEALTHY, false,
                "Full-size keyboard with colourful PBT keycaps.",
                "A playful full-size board with dye-sublimated PBT keycaps that will not shine, smooth linear switches "
                        + "and a sturdy steel plate.",
                List.of("1595225476474-87563907a212"),
                "Layout", "Full-size, 104 keys", "Keycaps", "PBT, dye-sublimated", "Switches", "Linear");
        add("WSP-3003", "Backlit Gaming Keyboard", "workspace", "Northfield", "99.00", null, Stock.OUT, false,
                "Per-key backlighting and 1000 Hz polling.",
                "Built for fast play with 1000 Hz polling, full n-key rollover and per-key lighting you can tune in "
                        + "software. A detachable wrist rest is included.",
                List.of("1612198188060-c7c2a3b66eae"),
                "Polling rate", "1000 Hz", "Lighting", "Per-key RGB", "Rollover", "Full n-key");

        // ---- Furniture
        add("FUR-4001", "Arc Lounge Chair", "furniture", "Lumen & Oak", "389.00", null, Stock.HEALTHY, false,
                "Sculpted lounge chair with a solid beech frame.",
                "Arc's curved shell is moulded for support and finished in a durable matte coating. The solid beech "
                        + "legs are oiled by hand.",
                List.of("1567538096630-e0c55bd6374c"),
                "Dimensions", "W 68 x D 72 x H 78 cm", "Materials", "Moulded shell, solid beech", "Assembly",
                "Legs attach in minutes");
        add("FUR-4002", "Velvet Three-Seat Sofa", "furniture", "Lumen & Oak", "1299.00", "1099.00", Stock.HEALTHY, true,
                "Deep-seated velvet sofa with feather-wrapped cushions.",
                "A generous three-seater upholstered in soft cotton velvet with deep seats and feather-wrapped foam "
                        + "cushions. The kiln-dried hardwood frame carries a 10-year warranty.",
                List.of("1555041469-a586c61ea9bc", "1524758631624-e2822e304c36"),
                "Dimensions", "W 214 x D 96 x H 84 cm", "Upholstery", "Cotton velvet", "Frame", "Kiln-dried hardwood",
                "Warranty", "10 years on frame");
        add("FUR-4003", "Oak Counter Stool", "furniture", "Lumen & Oak", "149.00", null, Stock.HEALTHY, false,
                "Solid oak stool for kitchen islands and counters.",
                "A simple, sturdy stool in solid white oak with a contoured seat and a footrest rail.",
                List.of("1503602642458-232111445657"),
                "Seat height", "65 cm", "Material", "Solid white oak", "Max load", "120 kg");
        add("FUR-4004", "Sunny Accent Armchair", "furniture", "Lumen & Oak", "459.00", null, Stock.LOW, false,
                "A cheerful accent armchair in mustard boucle.",
                "Wrapped in textured mustard boucle, this compact armchair brings colour and comfort to reading corners "
                        + "and bedrooms.",
                List.of("1586023492125-27b2c045efd7"),
                "Dimensions", "W 74 x D 78 x H 80 cm", "Upholstery", "Boucle", "Legs", "Powder-coated steel");

        // ---- Lighting & decor
        add("LGT-5001", "Halden Desk Lamp", "lighting", "Lumen & Oak", "89.00", null, Stock.HEALTHY, false,
                "Adjustable desk lamp with a warm, glare-free beam.",
                "A fully articulated arm and a weighted base let you aim light exactly where you need it. Ships with a "
                        + "warm-white LED bulb.",
                List.of("1507473885765-e6ed057f782c"),
                "Bulb", "E27 LED, 2700 K (included)", "Cable", "1.8 m with inline switch", "Finish", "Matte powder coat");
        add("LGT-5002", "Glow Pendant Light", "lighting", "Lumen & Oak", "139.00", null, Stock.HEALTHY, false,
                "Hand-blown glass pendant for dining tables.",
                "Each Glow pendant is mouth-blown, so every piece is slightly unique. Adjustable cord length suits low "
                        + "and high ceilings.",
                List.of("1513506003901-1e6a229e2d15"),
                "Diameter", "28 cm", "Cord", "Adjustable up to 2 m", "Bulb", "E27, not included");
        add("LGT-5003", "Amber Soy Candle", "lighting", "Lumen & Oak", "32.00", null, Stock.HEALTHY, false,
                "Hand-poured soy candle with notes of amber and cedar.",
                "Hand-poured in small batches with a cotton wick and a 50-hour burn time. Housed in a reusable glass "
                        + "vessel.",
                List.of("1603006905003-be475563bc59"),
                "Burn time", "Approx. 50 hours", "Wax", "100% soy", "Scent", "Amber, cedar, vanilla");

        // ---- Kitchen
        add("KIT-6001", "Stoneware Mug", "kitchen", "Fjell Ceramics", "24.00", null, Stock.HEALTHY, false,
                "A generous 350 ml mug with a speckled glaze.",
                "Thrown in stoneware and finished with a speckled glaze, this mug is microwave and dishwasher safe.",
                List.of("1514228742587-6b1558fcca3d"),
                "Capacity", "350 ml", "Material", "Stoneware", "Care", "Dishwasher and microwave safe");
        add("KIT-6002", "Espresso Cup Set", "kitchen", "Fjell Ceramics", "39.00", null, Stock.HEALTHY, false,
                "Four porcelain espresso cups with saucers.",
                "Thick-walled porcelain keeps espresso hot for longer. A set of four cups with matching saucers.",
                List.of("1495474472287-4d71bcdd2085"),
                "Set", "4 cups + 4 saucers", "Capacity", "90 ml", "Material", "Porcelain");
        add("KIT-6003", "Handmade Ceramic Bowl Set", "kitchen", "Fjell Ceramics", "68.00", null, Stock.HEALTHY, true,
                "Four handmade bowls in natural, earthy tones.",
                "Each bowl is wheel-thrown and glazed by hand, so tones vary slightly from piece to piece. Ideal for "
                        + "cereal, salads and soups.",
                List.of("1610701596007-11502861dcfa"),
                "Set", "4 bowls", "Diameter", "15 cm", "Care", "Dishwasher safe");
        add("KIT-6004", "Glazed Dinner Plate Set", "kitchen", "Fjell Ceramics", "84.00", "69.00", Stock.HEALTHY, false,
                "Reactive-glaze dinner plates, set of four.",
                "A set of four dinner plates in a reactive blue glaze that pools beautifully at the rim.",
                List.of("1578749556568-bc2c40e68b61"),
                "Set", "4 plates", "Diameter", "27 cm", "Material", "Stoneware");

        // ---- Fashion
        add("FSH-7001", "Essential Cotton Tee, White", "fashion", "Mira", "29.00", null, Stock.HEALTHY, false,
                "Heavyweight organic cotton tee with a relaxed fit.",
                "Cut from 220 gsm organic cotton with a relaxed fit and a ribbed crew neck that keeps its shape wash "
                        + "after wash.",
                List.of("1521572163474-6864f9cf17ab"),
                "Material", "100% organic cotton, 220 gsm", "Fit", "Relaxed", "Care", "Machine wash 30 C");
        add("FSH-7002", "Essential Cotton Tee, Black", "fashion", "Mira", "29.00", null, Stock.HEALTHY, false,
                "Heavyweight organic cotton tee in washed black.",
                "The same heavyweight organic tee, garment-dyed in a soft washed black.",
                List.of("1618354691373-d851c5c3a990"),
                "Material", "100% organic cotton, 220 gsm", "Fit", "Relaxed", "Care", "Machine wash 30 C");
        add("FSH-7003", "Classic Leather Jacket", "fashion", "Mira", "289.00", null, Stock.HEALTHY, true,
                "Timeless biker jacket in supple full-grain leather.",
                "A modern take on the classic biker, cut from full-grain leather that softens with wear. Fully lined "
                        + "with heavy-duty metal zips.",
                List.of("1551028719-00167b16eac5"),
                "Material", "Full-grain leather", "Lining", "Cotton twill", "Closure", "Asymmetric zip");
        add("FSH-7004", "Everyday Sneaker", "fashion", "Mira", "119.00", null, Stock.HEALTHY, false,
                "Clean, versatile sneaker with a cushioned sole.",
                "A versatile low-top with a breathable upper, cushioned insole and a durable rubber outsole.",
                List.of("1491553895911-0055eca6402d"),
                "Upper", "Engineered mesh", "Sole", "Natural rubber", "Fit", "True to size");
        add("FSH-7005", "Suede Low-Top", "fashion", "Mira", "139.00", "109.00", Stock.HEALTHY, false,
                "Soft suede low-top in a rich teal colourway.",
                "Premium suede with a padded collar and a lightweight cupsole for all-day comfort.",
                List.of("1560343090-f0409e92791a"),
                "Upper", "Suede", "Lining", "Leather", "Sole", "Rubber cupsole");
        add("FSH-7006", "Knit Wrap Poncho", "fashion", "Mira", "79.00", null, Stock.HEALTHY, false,
                ProductStatus.DRAFT,
                "Cosy chunky-knit poncho (coming soon).",
                "A cosy chunky-knit poncho for cooler days. Draft listing: not yet visible to customers.",
                List.of("1434389677669-e08b4cac3105"),
                "Material", "Wool blend", "Size", "One size");

        // ---- Accessories
        add("ACC-8001", "Commuter Backpack", "accessories", "Atlas", "119.00", null, Stock.HEALTHY, true,
                "Water-resistant backpack with a padded laptop sleeve.",
                "A 22 L everyday pack in water-resistant recycled nylon, with a padded 16\" laptop sleeve, quick-access "
                        + "pocket and luggage pass-through.",
                List.of("1553062407-98eeb64c6a62"),
                "Capacity", "22 L", "Laptop sleeve", "Up to 16\"", "Material", "Recycled nylon, water-resistant");
        add("ACC-8002", "Canvas Tote", "accessories", "Atlas", "45.00", null, Stock.HEALTHY, false,
                "Heavy cotton canvas tote with an inside pocket.",
                "A roomy tote in 16 oz cotton canvas with reinforced handles and an internal zip pocket.",
                List.of("1544816155-12df9643f363"),
                "Material", "16 oz cotton canvas", "Dimensions", "40 x 38 x 12 cm");
        add("ACC-8003", "Structured Leather Handbag", "accessories", "Atlas", "219.00", null, Stock.HEALTHY, false,
                "A structured top-handle bag in polished leather.",
                "Structured silhouette, polished leather and a detachable shoulder strap make this bag work from desk "
                        + "to dinner.",
                List.of("1584917865442-de89df76afd3"),
                "Material", "Polished leather", "Strap", "Detachable", "Dimensions", "26 x 19 x 11 cm");
        add("ACC-8004", "Roll-Top Backpack", "accessories", "Atlas", "99.00", null, Stock.HEALTHY, false,
                ProductStatus.ARCHIVED,
                "Expandable roll-top backpack (discontinued).",
                "An expandable roll-top pack. This product has been discontinued and is kept for order history.",
                List.of("1622560480605-d83c853bc5c3"),
                "Capacity", "18-24 L", "Material", "Waxed canvas");
        add("ACC-8005", "Round Acetate Sunglasses", "accessories", "Atlas", "129.00", null, Stock.HEALTHY, false,
                "Hand-polished acetate frames with UV400 lenses.",
                "Classic round frames in hand-polished acetate with polarised UV400 lenses and a protective case.",
                List.of("1572635196237-14b3f281503f"),
                "Lenses", "Polarised, UV400", "Frame", "Acetate", "Includes", "Hard case and cloth");
        add("ACC-8006", "Tinted Metal Sunglasses", "accessories", "Atlas", "139.00", null, Stock.LOW, false,
                "Lightweight metal frames with tinted lenses.",
                "Featherlight metal frames with adjustable nose pads and gradient-tinted UV400 lenses.",
                List.of("1577803645773-f96470509666"),
                "Lenses", "Gradient tint, UV400", "Frame", "Stainless steel");
        add("ACC-8007", "Gold Pendant Necklace", "accessories", "Atlas", "159.00", null, Stock.HEALTHY, false,
                "A delicate 18k gold-plated pendant necklace.",
                "A fine chain with a minimalist pendant in 18k gold plating over sterling silver.",
                List.of("1599643478518-a784e5dc4c8f"),
                "Material", "18k gold plate over sterling silver", "Length", "45 cm, adjustable");
        add("ACC-8008", "Freshwater Pearl Strand", "accessories", "Atlas", "249.00", null, Stock.HEALTHY, false,
                "Hand-knotted freshwater pearl necklace.",
                "Lustrous freshwater pearls, hand-knotted on silk with a sterling silver clasp.",
                List.of("1515562141207-7a88fb7ce338"),
                "Pearls", "7-8 mm freshwater", "Length", "45 cm", "Clasp", "Sterling silver");

        // ---- Beauty
        add("BTY-9001", "Daily Hydrating Cleanser", "beauty", "Verde Botanics", "24.00", null, Stock.HEALTHY, false,
                "Gentle, pH-balanced cleanser for every skin type.",
                "A low-foam gel cleanser with glycerin and aloe that removes the day without stripping the skin.",
                List.of("1620916566398-39f1143ab7be"),
                "Size", "150 ml", "Skin type", "All", "Key ingredients", "Aloe, glycerin");
        add("BTY-9002", "Botanical Serum Duo", "beauty", "Verde Botanics", "48.00", null, Stock.HEALTHY, true,
                "Vitamin C and hyaluronic serums for day and night.",
                "A brightening vitamin C serum for mornings and a plumping hyaluronic serum for evenings, in "
                        + "light-protective amber glass.",
                List.of("1611930022073-b7a4ba5fcccd"),
                "Size", "2 x 30 ml", "Key ingredients", "Vitamin C, hyaluronic acid", "Packaging", "Amber glass");
        add("BTY-9003", "Essentials Body Care Set", "beauty", "Verde Botanics", "56.00", null, Stock.HEALTHY, false,
                "Body wash, lotion and hand cream in refillable bottles.",
                "Three everyday essentials with a fresh, light scent, packaged in refillable bottles.",
                List.of("1631729371254-42c2892f0e6e"),
                "Includes", "Body wash, body lotion, hand cream", "Size", "3 x 250 ml");
        add("BTY-9004", "Skin Ritual Kit", "beauty", "Verde Botanics", "72.00", "59.00", Stock.HEALTHY, false,
                "A complete four-step skincare routine.",
                "Cleanser, toner, serum and moisturiser: a complete routine in travel-friendly sizes.",
                List.of("1612817288484-6f916006741a"),
                "Steps", "4", "Skin type", "Normal to dry");
        add("BTY-9005", "Pro Makeup Brush Set", "beauty", "Verde Botanics", "42.00", null, Stock.HEALTHY, false,
                "Twelve soft synthetic brushes with a roll-up case.",
                "Twelve vegan synthetic brushes for face and eyes, with a roll-up case for travel.",
                List.of("1596462502278-27bfdc403348"),
                "Brushes", "12", "Bristles", "Vegan synthetic");

        // ---- Fitness
        add("FIT-1101", "Performance Yoga Mat", "fitness", "Atlas Athletic", "68.00", null, Stock.HEALTHY, true,
                "Non-slip 5 mm mat with alignment markings.",
                "A grippy natural-rubber mat with a soft polyurethane top layer and subtle alignment lines.",
                List.of("1601925260368-ae2f83cf8b7f", "1544367567-0f2fcb009e0b"),
                "Thickness", "5 mm", "Dimensions", "183 x 68 cm", "Material", "Natural rubber, PU top");
        add("FIT-1102", "Dumbbell & Band Starter Kit", "fitness", "Atlas Athletic", "89.00", null, Stock.HEALTHY, false,
                "Two hex dumbbells plus a resistance band set.",
                "Everything you need to start training at home: two 5 kg rubber hex dumbbells and three resistance "
                        + "bands with handles.",
                List.of("1584735935682-2f2b69dff9d2"),
                "Dumbbells", "2 x 5 kg", "Bands", "3 resistance levels");
        add("FIT-1103", "Training Battle Rope", "fitness", "Atlas Athletic", "79.00", null, Stock.HEALTHY, false,
                "Heavy 9 m battle rope with anchor strap.",
                "A durable poly-dacron rope with heat-shrink handles for high-intensity conditioning.",
                List.of("1599058917212-d750089bc07e"),
                "Length", "9 m", "Diameter", "38 mm", "Includes", "Anchor strap");
        add("FIT-1104", "Insulated Steel Bottle", "fitness", "Atlas Athletic", "34.00", null, Stock.HEALTHY, false,
                "Keeps drinks cold for 24 hours.",
                "Double-wall vacuum insulation keeps drinks cold for 24 hours or hot for 12, in a powder-coated finish.",
                List.of("1602143407151-7111542de6e8"),
                "Capacity", "750 ml", "Insulation", "Double-wall vacuum", "Material", "18/8 stainless steel");
        add("FIT-1105", "Olympic Barbell", "fitness", "Atlas Athletic", "249.00", null, Stock.OUT, false,
                "20 kg Olympic bar with precision knurling.",
                "A 20 kg, 2.2 m Olympic barbell with dual knurl marks and smooth needle-bearing sleeves.",
                List.of("1517836357463-d25dfeac3438"),
                "Weight", "20 kg", "Length", "2.2 m", "Sleeves", "Needle bearing");
    }
}
