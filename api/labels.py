"""Farmer-friendly names for the model's inputs (English and Hindi)."""

SOIL_LABELS = {
    "alluvial soil": ("Alluvial soil", "जलोढ़ मिट्टी"),
    "black soil": ("Black soil", "काली मिट्टी"),
    "clay soil": ("Clay soil", "चिकनी मिट्टी"),
    "laterite soil": ("Laterite soil", "लैटेराइट मिट्टी"),
    "loamy soil": ("Loamy soil", "दोमट मिट्टी"),
    "red soil": ("Red soil", "लाल मिट्टी"),
    "sandy soil": ("Sandy soil", "बलुई मिट्टी"),
    "black cotton soil": ("Black cotton soil", "काली कपास मिट्टी"),
    "brown loamy soil": ("Brown loamy soil", "भूरी दोमट मिट्टी"),
    "clay loamy soil": ("Clay loam soil", "चिकनी दोमट मिट्टी"),
    "deep soil": ("Deep soil", "गहरी मिट्टी"),
    "friable soil": ("Friable (crumbly) soil", "भुरभुरी मिट्टी"),
    "heavy black soil": ("Heavy black soil", "भारी काली मिट्टी"),
    "heavy soil": ("Heavy soil", "भारी मिट्टी"),
    "light loamy soil": ("Light loamy soil", "हल्की दोमट मिट्टी"),
    "medium black soil": ("Medium black soil", "मध्यम काली मिट्टी"),
    "red loamy soil": ("Red loamy soil", "लाल दोमट मिट्टी"),
    "red lateritic loamy soil": ("Red lateritic loamy soil", "लाल लैटेराइट दोमट मिट्टी"),
    "rich red loamy soil": ("Rich red loamy soil", "उपजाऊ लाल दोमट मिट्टी"),
    "salty clay loamy soil": ("Salty clay loamy soil", "खारी चिकनी दोमट मिट्टी"),
    "sandy loamy soil": ("Sandy loamy soil", "बलुई दोमट मिट्टी"),
    "sandy clay loamy soil": ("Sandy clay loamy soil", "बलुई चिकनी दोमट मिट्टी"),
    "shallow black soil": ("Shallow black soil", "उथली काली मिट्टी"),
    "silty loamy soil": ("Silty loamy soil", "गाद वाली दोमट मिट्टी"),
    "well-drained loamy soil": ("Well-drained loamy soil", "अच्छे जल-निकास वाली दोमट मिट्टी"),
    "well-drained soil": ("Well-drained soil", "अच्छे जल-निकास वाली मिट्टी"),
    "well-grained deep loamy moist soil": ("Deep loamy moist soil", "गहरी नम दोमट मिट्टी"),
    "cotton soil": ("Cotton soil", "कपास की मिट्टी"),
    "light soi": ("Light soil", "हल्की मिट्टी"),
}

CROP_TYPE_LABELS = {
    "Root&tuber": ("Root and tuber crops", "कंद वाली फसलें"),
    "bulbvegetables": ("Bulb vegetables (onion, garlic)", "प्याज-लहसुन वर्ग"),
    "cereals": ("Cereals", "अनाज"),
    "colecrops": ("Cole crops (cabbage family)", "गोभी वर्ग"),
    "fibre crop": ("Fibre crops", "रेशे वाली फसलें"),
    "millets": ("Millets", "मोटे अनाज (मिलेट)"),
    "oil seeds": ("Oilseeds", "तिलहन"),
    "pulses": ("Pulses", "दलहन"),
    "sugar crops": ("Sugar crops", "शर्करा वाली फसलें"),
    "vegetables": ("Vegetables", "सब्ज़ियाँ"),
}

SEASON_LABELS = {
    "kharif": ("Kharif (monsoon, Jun to Oct)", "खरीफ (बरसात, जून से अक्टूबर)"),
    "rabi": ("Rabi (winter, Nov to Mar)", "रबी (सर्दी, नवंबर से मार्च)"),
    "Zaid": ("Zaid (summer, Apr to May)", "ज़ायद (गर्मी, अप्रैल से मई)"),
}


def season_for_month(month: int) -> str:
    if 6 <= month <= 10:
        return "kharif"
    if month in (11, 12, 1, 2, 3):
        return "rabi"
    return "Zaid"
