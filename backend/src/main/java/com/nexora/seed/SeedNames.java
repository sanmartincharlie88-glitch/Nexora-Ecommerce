package com.nexora.seed;

/** Text pools for synthetic demo data. All people are fictional; e-mail addresses use the reserved example.com. */
final class SeedNames {

    private SeedNames() {
    }

    record City(String city, String state, String postalCode, String country) {
    }

    static final String[] FIRST = {
            "Ava", "Liam", "Maya", "Noah", "Zoe", "Ethan", "Isla", "Lucas", "Chloe", "Mateo",
            "Priya", "Daniel", "Sofia", "Omar", "Hana", "Leo", "Grace", "Aiden", "Nora", "Kai",
            "Elena", "Samuel", "Amara", "Jonah", "Mei", "Theo", "Lucia", "Ravi", "Freya", "Diego"};

    static final String[] LAST = {
            "Thompson", "Nguyen", "Patel", "Garcia", "Kim", "Okafor", "Silva", "Novak", "Rossi", "Haddad",
            "Larsen", "Mendes", "Chen", "Walker", "Bennett", "Ito", "Kowalski", "Reyes", "Fischer", "Murphy",
            "Ahmed", "Costa", "Jensen", "Morales", "Park", "Dubois", "Hughes", "Sato", "Romero", "Ward"};

    static final City[] CITIES = {
            new City("Austin", "TX", "78701", "US"),
            new City("Seattle", "WA", "98101", "US"),
            new City("Denver", "CO", "80202", "US"),
            new City("Chicago", "IL", "60601", "US"),
            new City("Brooklyn", "NY", "11201", "US"),
            new City("Portland", "OR", "97205", "US"),
            new City("Atlanta", "GA", "30303", "US"),
            new City("Boston", "MA", "02108", "US"),
            new City("San Diego", "CA", "92101", "US"),
            new City("Minneapolis", "MN", "55401", "US"),
            new City("Nashville", "TN", "37203", "US"),
            new City("Miami", "FL", "33130", "US"),
            new City("Phoenix", "AZ", "85004", "US"),
            new City("Philadelphia", "PA", "19103", "US"),
            new City("Toronto", "ON", "M5V 2T6", "CA"),
            new City("Vancouver", "BC", "V6B 1A1", "CA"),
            new City("London", null, "EC1A 1BB", "GB"),
            new City("Dublin", null, "D02 X285", "IE")};

    static final String[] STREETS = {
            "Maple Avenue", "Oak Street", "Cedar Lane", "Pine Road", "Elm Street", "Lakeview Drive", "Hillcrest Road",
            "Park Avenue", "River Road", "Sunset Boulevard", "Willow Way", "Highland Avenue", "Church Street",
            "Mill Lane", "Harbor View"};

    static final String[] CARRIERS = {"UPS", "FedEx", "USPS", "DHL"};

    static final String[] NOTES = {
            "Please leave the parcel with the front desk.",
            "This is a gift, please don't include the receipt.",
            "Ring the bell twice, thank you!",
            "Side gate is unlocked if nobody answers."};

    static final String[] REFUND_REASONS = {
            "Item arrived damaged", "Customer changed their mind", "Wrong size ordered", "Item not as described"};

    static final String[][] REVIEWS_5 = {
            {"Absolutely love it", "The quality is outstanding and it looks even better in person. Delivery was quick "
                    + "and the packaging was thoughtful."},
            {"Exceeded expectations", "I've been using it daily for a few weeks now and it still feels brand new. "
                    + "Highly recommend."},
            {"Worth every penny", "Exactly as described, arrived early, and the attention to detail really shows."},
            {"Bought a second one", "Bought this as a gift and ended up ordering another one for myself."},
            {"Beautifully made", "Great value for the quality. Customer service answered my question within an hour."},
            {"One of my best purchases", "Solid, well made and genuinely useful. One of my favourite purchases this "
                    + "year."}};

    static final String[][] REVIEWS_4 = {
            {"Really good", "Very happy with it. Took a day or two to get used to, but now I use it all the time."},
            {"Very happy overall", "Good quality and a fair price. I'd give five stars if it came in more colours."},
            {"Great, with one small caveat", "Works well and looks great. Shipping took a little longer than "
                    + "expected."},
            {"Solid choice", "Does exactly what I needed. The packaging could use less plastic, but the product itself "
                    + "is great."},
            {"Nice quality", "Well made and comfortable. Slightly smaller than I imagined from the photos."}};

    static final String[][] REVIEWS_3 = {
            {"Decent, not amazing", "It does the job, but I expected a bit more for the price."},
            {"It's okay", "Quality is fine, though the finish isn't quite as nice as in the photos."},
            {"Mixed feelings", "Some things I like, some I don't. Probably fine for most people."}};

    static final String[][] REVIEWS_LOW = {
            {"Not for me", "Unfortunately it didn't meet my expectations and I'm considering a return."},
            {"Disappointed", "Arrived with a small defect. Support was helpful, but I'd hoped for better quality "
                    + "control."},
            {"Expected better", "Not quite as described in a couple of areas, so I'm sending it back."}};
}
