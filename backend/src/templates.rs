use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventTemplate {
    pub name: String,
    pub category: String,
    pub description: String,
    pub typical_dress_code: String,
    pub default_duration_hours: f32,
    pub ritual_tags: Vec<String>,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecklistItemTemplate {
    pub title: String,
    /// Suggested category: 'ritual', 'samagri', 'attire', 'gifting', 'logistics', 'vendor', 'other'
    pub category: String,
    /// 'bride', 'groom', or 'shared'
    pub side: String,
    /// Optional matching EventTemplate name so seeded rows link to the right event
    pub event_name: Option<String>,
    pub notes: Option<String>,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CulturalTemplate {
    pub id: String,
    pub name: String,
    pub region_or_tradition: String,
    pub description: String,
    pub events: Vec<EventTemplate>,
    pub checklist: Vec<ChecklistItemTemplate>,
}

fn ev(
    name: &str,
    category: &str,
    description: &str,
    typical_dress_code: &str,
    default_duration_hours: f32,
    ritual_tags: &[&str],
    sort_order: i64,
) -> EventTemplate {
    EventTemplate {
        name: name.to_string(),
        category: category.to_string(),
        description: description.to_string(),
        typical_dress_code: typical_dress_code.to_string(),
        default_duration_hours,
        ritual_tags: ritual_tags.iter().map(|s| s.to_string()).collect(),
        sort_order,
    }
}

fn cl(
    title: &str,
    category: &str,
    side: &str,
    event_name: Option<&str>,
    notes: Option<&str>,
    sort_order: i64,
) -> ChecklistItemTemplate {
    ChecklistItemTemplate {
        title: title.to_string(),
        category: category.to_string(),
        side: side.to_string(),
        event_name: event_name.map(|s| s.to_string()),
        notes: notes.map(|s| s.to_string()),
        sort_order,
    }
}

pub fn all_templates() -> Vec<CulturalTemplate> {
    vec![
        CulturalTemplate {
            id: "punjabi_sikh".to_string(),
            name: "Punjabi Sikh Wedding (Anand Karaj)".to_string(),
            region_or_tradition: "North India / Punjab (Sikh)".to_string(),
            description: "Vibrant Sikh celebrations featuring Roka/Kurmai, Mehendi, Maiyan, Jaggo/Sangeet, Chooda & Kalire, Baraat & Milni, Anand Karaj, and Doli/Reception.".to_string(),
            events: vec![
                ev("Roka / Kurmai", "pre_wedding", "Formal engagement announcement, shagun exchange, and ring ceremony.", "Indo-Western / Festive", 3.0, &["shagun", "kurmai"], 10),
                ev("Mehendi", "pre_wedding", "Henna afternoon with dhol, folk songs, and light bites.", "Bright Pastels / Floral", 4.0, &["henna", "dhol"], 20),
                ev("Maiyan / Haldi", "pre_wedding", "Vatna turmeric blessing ceremony with family.", "Yellow / Mustard", 2.5, &["vatna", "maiyan"], 30),
                ev("Sangeet / Jaggo", "pre_wedding", "Music, family dance performances, and late-night Jaggo procession.", "Glam / Cocktail Ethnic", 5.0, &["dance", "jaggo", "dj"], 40),
                ev("Chooda & Kalire", "pre_wedding", "Maternal uncle presents the red bangles and bridal kalire.", "Traditional Morning Ethnic", 2.0, &["chooda", "kalire"], 50),
                ev("Baraat & Milni", "ceremony", "Groom's procession with dhol/band followed by family welcomes and Ardas.", "Royal Ethnic / Sherwani", 1.5, &["baraat", "milni"], 60),
                ev("Anand Karaj", "ceremony", "Sacred four Laavan ceremony at the Gurudwara.", "Traditional Modest Formal", 2.5, &["anand_karaj", "laavan"], 70),
                ev("Doli & Reception", "reception", "Bridal send-off (Doli), Pani Varna welcome, and evening banquet.", "Formal / Evening Ethnic", 4.0, &["doli", "dinner"], 80),
            ],
            checklist: vec![
                cl("Book Gurudwara Sahib slot & confirm Langar headcount", "vendor", "shared", Some("Anand Karaj"), Some("Confirm Ardas timing and modest head-covering rules for guests"), 10),
                cl("Arrange Rumala Sahib & Palla (chunni) for Laavan", "samagri", "bride", Some("Anand Karaj"), Some("Match Palla color with bride and groom outfits"), 20),
                cl("Prepare Chooda bangles & milk/lassi bowl for purification", "samagri", "bride", Some("Chooda & Kalire"), Some("Coordinate with maternal uncle (Mama)"), 30),
                cl("Pack bridal Kalire & white veil/cover", "ritual", "bride", Some("Chooda & Kalire"), None, 40),
                cl("Prepare Vatna (besan, turmeric, mustard oil) & red cloth canopy", "samagri", "shared", Some("Maiyan / Haldi"), None, 50),
                cl("Arrange decorated Jaggo brass pot, candles/LEDs & sticks", "samagri", "shared", Some("Sangeet / Jaggo"), None, 60),
                cl("Order Milni garlands & shagun envelopes for elders", "gifting", "shared", Some("Baraat & Milni"), Some("List exact pairs (father, Mama, Chacha, etc.)"), 70),
                cl("Arrange groom's Sehra, Kalgi, and Kirpan", "attire", "groom", Some("Baraat & Milni"), None, 80),
                cl("Stock head scarves (rumals) at Gurudwara entrance", "logistics", "shared", Some("Anand Karaj"), None, 90),
                cl("Prepare Pani Varna copper kalash & Doli sweets/rice", "ritual", "shared", Some("Doli & Reception"), None, 100),
                cl("Order Bhaji (sweet/dry fruit) return-gift boxes", "gifting", "shared", Some("Doli & Reception"), None, 110),
            ],
        },
        CulturalTemplate {
            id: "punjabi_hindu".to_string(),
            name: "Punjabi Hindu Wedding".to_string(),
            region_or_tradition: "North India / Punjab (Hindu)".to_string(),
            description: "High-energy Hindu Punjabi celebrations with Roka, Mehendi, Haldi/Maiyan, Jaggo/Sangeet, Chooda & Kalire, Baraat & Milni, Jaimala & Pheras, and Vidaai.".to_string(),
            events: vec![
                ev("Roka / Engagement", "pre_wedding", "Formal announcement, shagun exchange, and ring ceremony.", "Indo-Western / Festive", 3.0, &["shagun", "rings"], 10),
                ev("Mehendi", "pre_wedding", "Henna afternoon with dhol, folk songs, and light bites.", "Bright Pastels / Floral", 4.0, &["henna", "dhol"], 20),
                ev("Haldi / Maiyan", "pre_wedding", "Vatna turmeric blessing ceremony and Gharaoli.", "Yellow / Mustard", 2.5, &["turmeric", "vatna", "gharaoli"], 30),
                ev("Sangeet / Jaggo", "pre_wedding", "Music, family dance performances, and late-night Jaggo celebration.", "Glam / Cocktail Ethnic", 5.0, &["dance", "jaggo", "dj"], 40),
                ev("Chooda & Kalire", "pre_wedding", "Maternal uncle presents the red bangles and bridal kalire.", "Traditional Morning Ethnic", 2.0, &["chooda", "kalire"], 50),
                ev("Baraat & Milni", "ceremony", "Groom's procession with dhol/ghodi followed by Milni welcomes.", "Royal Ethnic / Sherwani", 1.5, &["baraat", "milni"], 60),
                ev("Jaimala & Pheras", "ceremony", "Garland exchange, sacred fire ceremony, and seven vows.", "Traditional Formal", 2.5, &["jaimala", "pheras"], 70),
                ev("Vidaai & Reception", "reception", "Emotional send-off, Pani Varna welcome, and celebration banquet.", "Formal / Ethnic Evening", 4.0, &["vidaai", "dinner"], 80),
            ],
            checklist: vec![
                cl("Book Pandit ji & finalize muhurat timing for Pheras", "vendor", "shared", Some("Jaimala & Pheras"), None, 10),
                cl("Prepare Havan samagri (ghee, wood, camphor, puffed rice, kalash)", "samagri", "shared", Some("Jaimala & Pheras"), Some("Double-check list with Pandit ji"), 20),
                cl("Prepare Chooda bangles & milk/lassi bowl for purification", "samagri", "bride", Some("Chooda & Kalire"), None, 30),
                cl("Arrange bridal Kalire & unmarried friends' shake moment", "ritual", "bride", Some("Chooda & Kalire"), None, 40),
                cl("Prepare Vatna paste & decorated Gharaoli earthen pot", "samagri", "shared", Some("Haldi / Maiyan"), None, 50),
                cl("Arrange Jaggo pots, diyas/LEDs & dhol player", "vendor", "shared", Some("Sangeet / Jaggo"), None, 60),
                cl("Book Ghodi/vintage car & band for Baraat", "vendor", "groom", Some("Baraat & Milni"), None, 70),
                cl("Prepare Milni garlands & shagun envelopes", "gifting", "shared", Some("Baraat & Milni"), None, 80),
                cl("Order fresh Jaimala (Varmala) garlands", "samagri", "shared", Some("Jaimala & Pheras"), Some("Keep refrigerated until ceremony"), 90),
                cl("Prepare Vidaai puffed rice, kalash & Pani Varna tray", "ritual", "shared", Some("Vidaai & Reception"), None, 100),
                cl("Order Bhaji boxes for guests and relatives", "gifting", "shared", Some("Vidaai & Reception"), None, 110),
            ],
        },
        CulturalTemplate {
            id: "gujarati".to_string(),
            name: "Gujarati Wedding".to_string(),
            region_or_tradition: "West India / Gujarat".to_string(),
            description: "Joyful traditions featuring Chandlo Matli, Griha Shanti, Mameru/Mosalu, Mehendi, Pithi, Garba/Raas, Jaan Aagman & Ponkvu, Hast Melap & Mangal Pheras.".to_string(),
            events: vec![
                ev("Chandlo Matli & Gol Dhana", "pre_wedding", "Formal betrothal with tilak, gifts, and jaggery-coriander seeds.", "Traditional Festive", 2.5, &["tilak", "gol_dhana"], 10),
                ev("Griha Shanti", "pre_wedding", "Prayer ceremony invoking peace and blessings at each family home.", "Traditional Silk", 2.5, &["puja", "mandap"], 20),
                ev("Mameru / Mosalu", "pre_wedding", "Bride's maternal uncle brings traditional gifts, Panetar, jewelry, and sweets.", "Traditional Festive", 2.0, &["mameru", "mosalu"], 30),
                ev("Mehendi", "pre_wedding", "Intimate henna gathering with music and snacks.", "Vibrant Ethnic", 3.5, &["henna"], 40),
                ev("Pithi", "pre_wedding", "Turmeric, sandalwood, and rosewater paste ritual.", "Yellow / White", 2.0, &["turmeric", "pithi"], 50),
                ev("Garba & Raas / Sangeet", "pre_wedding", "High-energy Garba and Dandiya Raas night with live orchestra.", "Chaniya Choli / Kediyu", 5.0, &["garba", "dandiya", "dance"], 60),
                ev("Jaan Aagman & Ponkvu", "ceremony", "Groom's procession welcome by the bride's mother.", "Traditional Royal", 1.5, &["jaan", "ponkvu"], 70),
                ev("Hast Melap & Mangal Pheras", "ceremony", "Wedding vows, Kanyadaan, Antarpaat, and four Mangal Pheras.", "Traditional Bridal / Panetar", 3.0, &["hast_melap", "pheras", "kanyadaan"], 80),
                ev("Reception & Vidaai", "reception", "Celebration feast and warm send-off.", "Formal Ethnic / Evening", 4.0, &["dinner", "vidaai"], 90),
            ],
            checklist: vec![
                cl("Pack Gol (jaggery) & Dhana (coriander seeds) packets", "samagri", "shared", Some("Chandlo Matli & Gol Dhana"), None, 10),
                cl("Confirm Maharaj/Priest & Mandap Muhurat samagri", "vendor", "shared", Some("Griha Shanti"), None, 20),
                cl("Coordinate Mameru / Mosalu trays (Panetar, jewelry, sweets)", "gifting", "bride", Some("Mameru / Mosalu"), Some("Confirm arrival timing with maternal uncle (Mama)"), 30),
                cl("Prepare Pithi paste (turmeric, sandalwood, rosewater, herbs)", "samagri", "shared", Some("Pithi"), None, 40),
                cl("Arrange decorated Dandiya sticks & live Garba singer/DJ", "vendor", "shared", Some("Garba & Raas / Sangeet"), None, 50),
                cl("Prepare Ponkvu welcome thali (dudhpak/diya/rice/clay pots)", "ritual", "bride", Some("Jaan Aagman & Ponkvu"), None, 60),
                cl("Arrange Antarpaat curtain cloth for Hast Melap", "samagri", "shared", Some("Hast Melap & Mangal Pheras"), None, 70),
                cl("Confirm bridal Panetar & Gharchola drape from groom's family", "attire", "shared", Some("Hast Melap & Mangal Pheras"), None, 80),
                cl("Assign family member for Madhuparka & Joota/nose-pulling fun", "ritual", "shared", Some("Jaan Aagman & Ponkvu"), None, 90),
                cl("Prepare items for four Mangal Pheras & Saptapadi", "samagri", "shared", Some("Hast Melap & Mangal Pheras"), None, 100),
                cl("Order sweet/savory return gift boxes for guests", "gifting", "shared", Some("Reception & Vidaai"), None, 110),
            ],
        },
        CulturalTemplate {
            id: "bengali".to_string(),
            name: "Bengali Wedding".to_string(),
            region_or_tradition: "East India / West Bengal".to_string(),
            description: "Graceful Bengali traditions spanning Ashirbaad, Aiburobhaat, Dodhi Mongol & Gaye Holud, Biye & Shubho Drishti, Bidaai & Bodhu Boron, and Bou Bhaat.".to_string(),
            events: vec![
                ev("Ashirbaad", "pre_wedding", "Formal blessing ceremony with dhaan-durba, gold coins, and sweets.", "Traditional Silk / Saree", 2.5, &["ashirbaad", "blessing"], 10),
                ev("Aiburobhaat", "pre_wedding", "Last traditional unmarried meal hosted for the bride and groom by family.", "Festive Traditional", 2.5, &["aiburobhaat", "feast"], 20),
                ev("Dodhi Mongol & Gaye Holud", "pre_wedding", "Dawn ritual with curd-flattened rice followed by turmeric paste blessing and Tatta exchange.", "Yellow / Red-White Saree", 3.5, &["gaye_holud", "tatta"], 30),
                ev("Biye & Shubho Drishti", "ceremony", "Sacred wedding with Saat Paak, Shubho Drishti, Mala Badal, and Sindoor Daan.", "Benarasi Saree / Dhoti-Panjabi", 3.5, &["biye", "shubho_drishti", "sindoor_daan"], 40),
                ev("Bidaai & Bodhu Boron", "ceremony", "Emotional farewell followed by welcoming the bride into her new home.", "Traditional Red Benarasi", 2.0, &["bidaai", "bodhu_boron"], 50),
                ev("Bou Bhaat / Reception", "reception", "Post-wedding feast hosted by the groom's family.", "Formal Ethnic / Silk", 4.0, &["bou_bhaat", "dinner"], 60),
            ],
            checklist: vec![
                cl("Prepare Ashirbaad platter (dhaan, durba grass, sweets, gifts)", "samagri", "shared", Some("Ashirbaad"), None, 10),
                cl("Decorate Tatta gift trays (fish, sweets, cosmetics, sarees)", "gifting", "shared", Some("Dodhi Mongol & Gaye Holud"), Some("Pack in matching colored cellophane and ribbons"), 20),
                cl("Arrange Shankha (conch) & Pola (red coral) bangles", "attire", "bride", Some("Dodhi Mongol & Gaye Holud"), None, 30),
                cl("Prepare Dodhi Mongol curd, flattened rice (chire) & banana", "samagri", "shared", Some("Dodhi Mongol & Gaye Holud"), None, 40),
                cl("Buy groom's Topor & bride's Mukut headgear", "attire", "shared", Some("Biye & Shubho Drishti"), None, 50),
                cl("Prepare Gaach Kouto (wooden vessel) & Sindoor Kouto", "samagri", "shared", Some("Biye & Shubho Drishti"), None, 60),
                cl("Source fresh betel (paan) leaves for Shubho Drishti", "samagri", "bride", Some("Biye & Shubho Drishti"), None, 70),
                cl("Arrange conch shell (shankha) for Ulu Dhwani & elders", "ritual", "shared", Some("Biye & Shubho Drishti"), None, 80),
                cl("Book Purohit (priest) & Shehnai / Dhol musicians", "vendor", "shared", Some("Biye & Shubho Drishti"), None, 90),
                cl("Prepare Boron Dala (winnowing tray), alta plate & milk for Bodhu Boron", "ritual", "groom", Some("Bidaai & Bodhu Boron"), None, 100),
                cl("Coordinate Bhaat Kapor platter for Bou Bhaat morning", "ritual", "groom", Some("Bou Bhaat / Reception"), None, 110),
            ],
        },
        CulturalTemplate {
            id: "tamil".to_string(),
            name: "Tamil Wedding".to_string(),
            region_or_tradition: "South India / Tamil Nadu".to_string(),
            description: "Sacred Tamil temple-style rituals including Nichayathartham, Sumangali Prarthanai & Panda Kaal, Vratham & Kashi Yatra, Oonjal, Muhurtham (Thaali), Kalyana Virundhu, and Maruveedu.".to_string(),
            events: vec![
                ev("Nichayathartham", "pre_wedding", "Formal engagement with Lagna Patrika reading and exchange of Seeru plates.", "Kanjeevaram Saree / Veshti", 2.5, &["nichayathartham", "lagna"], 10),
                ev("Sumangali Prarthanai & Panda Kaal", "pre_wedding", "Ancestral women's blessings and bamboo pillar worship for auspiciousness.", "Traditional Silk", 2.5, &["sumangali", "panda_kaal"], 20),
                ev("Vratham & Kashi Yatra", "ceremony", "Pre-wedding vow ritual followed by the groom's playful mock pilgrimage.", "Traditional Veshti / Silk", 1.5, &["vratham", "kashi_yatra"], 30),
                ev("Oonjal & Maalai Maatral", "ceremony", "Garland exchange and rhythmic swing ceremony with folk songs.", "Kanjeevaram / Pattu Veshti", 1.5, &["oonjal", "maalai_maatral"], 40),
                ev("Muhurtham (Thaali & Saptapadi)", "ceremony", "Auspicious Thirumangalyam tying (three knots) and seven sacred steps.", "Madisar / Nine-Yard Saree / Veshti", 2.5, &["muhurtham", "thaali", "saptapadi"], 50),
                ev("Kalyana Virundhu", "reception", "Traditional multi-course Tamil banana-leaf wedding feast.", "Traditional", 2.5, &["kalyana_virundhu", "feast"], 60),
                ev("Reception & Maruveedu", "reception", "Evening celebration gala and bride's family return welcome (Maruveedu).", "Formal / Silk / Cocktail", 4.0, &["reception", "maruveedu"], 70),
            ],
            checklist: vec![
                cl("Prepare Seeru plates (fruits, turmeric, kumkum, betel, coconut, sweets)", "samagri", "shared", Some("Nichayathartham"), Some("Typically an odd number of plates (5, 7, 9, or 11)"), 10),
                cl("Arrange Lagna Patrika scroll & turmeric-coated invitation", "ritual", "shared", Some("Nichayathartham"), None, 20),
                cl("Source bamboo pole, mango leaves & turmeric paste for Panda Kaal", "samagri", "shared", Some("Sumangali Prarthanai & Panda Kaal"), None, 30),
                cl("Sprout 9 grains in Pallikal earthen pots", "samagri", "shared", Some("Sumangali Prarthanai & Panda Kaal"), None, 40),
                cl("Assemble Kashi Yatra props (umbrella, hand fan, walking stick, books)", "ritual", "groom", Some("Vratham & Kashi Yatra"), None, 50),
                cl("Prepare Thirumangalyam (Thaali) & turmeric-coated sacred thread", "samagri", "groom", Some("Muhurtham (Thaali & Saptapadi)"), None, 60),
                cl("Confirm Kanjeevaram / Madisar saree & Pattu Veshti attire", "attire", "shared", Some("Muhurtham (Thaali & Saptapadi)"), None, 70),
                cl("Book Nadaswaram & Thavil ensemble", "vendor", "shared", Some("Muhurtham (Thaali & Saptapadi)"), None, 80),
                cl("Prepare colored rice balls & lamps for Oonjal ceremony", "ritual", "shared", Some("Oonjal & Maalai Maatral"), None, 90),
                cl("Confirm fresh banana leaves & traditional menu for Kalyana Virundhu", "logistics", "shared", Some("Kalyana Virundhu"), None, 100),
                cl("Pack Thamboolam return-gift bags (coconut, betel, blouse piece)", "gifting", "shared", Some("Kalyana Virundhu"), None, 110),
            ],
        },
        CulturalTemplate {
            id: "marwari".to_string(),
            name: "Marwari Wedding".to_string(),
            region_or_tradition: "Rajasthan / Marwar".to_string(),
            description: "Royal Marwari customs featuring Vinayak Sthapana & Mudda Tikka, Bhaat/Mayra, Mehendi & Sangeet, Pithi Dastoor, Nikaasi & Toran Marna, Jaimala & Pheras, and Vidaai.".to_string(),
            events: vec![
                ev("Vinayak Sthapana & Mudda Tikka", "pre_wedding", "Invocation of Lord Ganesha and formal blessing/tilak ceremony.", "Traditional Bandhani / Festive", 2.5, &["vinayak", "mudda_tikka"], 10),
                ev("Bhaat / Mayra", "pre_wedding", "Maternal uncle arrives with royal gifts, chunari, and clothes for the entire family.", "Gota Patti / Leheriya", 3.0, &["bhaat", "mayra"], 20),
                ev("Mehendi & Sangeet", "pre_wedding", "Vibrant henna celebration, Ghoomar dances, and folk music.", "Colorful Rajasthani Ethnic", 4.5, &["henna", "sangeet", "ghoomar"], 30),
                ev("Pithi Dastoor", "pre_wedding", "Auspicious turmeric and sandalwood paste blessing ritual.", "Yellow / Marigold", 2.5, &["pithi", "turmeric"], 40),
                ev("Nikaasi & Toran Marna", "ceremony", "Groom's royal procession and ceremonial striking of the Toran at the bride's entrance.", "Royal Sherwani / Safa", 2.0, &["nikaasi", "toran"], 50),
                ev("Jaimala & Pheras", "ceremony", "Garland exchange, Hathleva ritual, and sacred fire vows.", "Traditional Poshak / Bridal", 3.0, &["jaimala", "hathleva", "pheras"], 60),
                ev("Vidaai & Pag Phera", "reception", "Warm send-off, Griha Pravesh welcome, and bride's first visit home.", "Formal Ethnic / Evening", 4.0, &["vidaai", "pag_phera"], 70),
            ],
            checklist: vec![
                cl("Set up Vinayak idol, copper kalash & kumkum-moli thali", "samagri", "shared", Some("Vinayak Sthapana & Mudda Tikka"), None, 10),
                cl("Prepare Bhaat / Mayra gift trunks, Chunari & sweets", "gifting", "bride", Some("Bhaat / Mayra"), Some("Coordinate procession entry with maternal uncle (Mama)"), 20),
                cl("Prepare Pithi mix (turmeric, besan, sandalwood, mustard oil)", "samagri", "shared", Some("Pithi Dastoor"), None, 30),
                cl("Arrange decorated wooden Toran & neem twig for entrance", "samagri", "bride", Some("Nikaasi & Toran Marna"), None, 40),
                cl("Prepare groom's Safa, Kalgi, sword & Sehra", "attire", "groom", Some("Nikaasi & Toran Marna"), None, 50),
                cl("Book Ghodi/elephant/vintage car & royal brass band for Nikaasi", "vendor", "groom", Some("Nikaasi & Toran Marna"), None, 60),
                cl("Prepare Hathleva paste (henna/turmeric) & ceremonial cloth", "samagri", "shared", Some("Jaimala & Pheras"), None, 70),
                cl("Book Pandit ji & confirm Havan samagri checklist", "vendor", "shared", Some("Jaimala & Pheras"), None, 80),
                cl("Confirm Bandhani / Gota Patti outfits & jewelry", "attire", "shared", Some("Mehendi & Sangeet"), None, 90),
                cl("Prepare Shagun ledger for logging cash/gold gifts", "logistics", "shared", Some("Jaimala & Pheras"), None, 100),
                cl("Order Bhaji & Rajasthani mithai return boxes", "gifting", "shared", Some("Vidaai & Pag Phera"), None, 110),
            ],
        },
        CulturalTemplate {
            id: "south_indian".to_string(),
            name: "South Indian Wedding".to_string(),
            region_or_tradition: "South India (Pan-Regional)".to_string(),
            description: "Graceful temple-inspired rituals including Nichayathartham, Vratham, Haldi/Nalangu, Muhurtham, and Sadya feast.".to_string(),
            events: vec![
                ev("Nichayathartham", "pre_wedding", "Engagement ceremony with exchange of lagna patrika and rings.", "Silk Saree / Veshti", 2.5, &["engagement", "lagna"], 10),
                ev("Mehendi & Sangeet", "pre_wedding", "Evening of henna, music, and family performances.", "Festive Ethnic", 4.0, &["henna", "music"], 20),
                ev("Vratham / Nalangu", "pre_wedding", "Pre-wedding blessings and playful turmeric rituals.", "Traditional Yellow / Cotton Silk", 2.0, &["nalangu", "turmeric"], 30),
                ev("Kashi Yatra & Oonjal", "ceremony", "Mock pilgrimage procession followed by the swing ceremony.", "Kanjeevaram / Mundu", 1.5, &["kashi_yatra", "oonjal"], 40),
                ev("Muhurtham", "ceremony", "Auspicious wedding ceremony with Mangalsutra tying and Saptapadi.", "Traditional Silk", 2.5, &["muhurtham", "mangalsutra"], 50),
                ev("Sadya Lunch", "reception", "Traditional multi-course banana-leaf wedding feast.", "Traditional", 2.5, &["sadya", "feast"], 60),
                ev("Reception", "reception", "Evening gala celebrating the newlyweds.", "Formal / Cocktail", 4.0, &["dinner", "photos"], 70),
            ],
            checklist: vec![
                cl("Prepare Lagna Patrika & engagement gift platters", "samagri", "shared", Some("Nichayathartham"), None, 10),
                cl("Arrange turmeric, sandalwood & flower petals for Nalangu", "samagri", "shared", Some("Vratham / Nalangu"), None, 20),
                cl("Assemble Kashi Yatra umbrella, fan & walking stick", "ritual", "groom", Some("Kashi Yatra & Oonjal"), None, 30),
                cl("Decorate Oonjal swing with marigold and jasmine garlands", "logistics", "shared", Some("Kashi Yatra & Oonjal"), None, 40),
                cl("Confirm Mangalsutra / sacred thread & priest booking", "samagri", "shared", Some("Muhurtham"), None, 50),
                cl("Arrange banana leaves & seating rounds for Sadya Lunch", "logistics", "shared", Some("Sadya Lunch"), None, 60),
                cl("Prepare return-gift Thamboolam bags", "gifting", "shared", Some("Reception"), None, 70),
            ],
        },
        CulturalTemplate {
            id: "nikah".to_string(),
            name: "Nikah & Walima".to_string(),
            region_or_tradition: "South Asian Muslim".to_string(),
            description: "Classic multi-day celebration spanning Dholki, Mayun/Haldi, Mehendi, Nikah & Rukhsati, and Walima.".to_string(),
            events: vec![
                ev("Dholki", "pre_wedding", "Intimate evening of folk songs, dholak, and home-style treats.", "Casual Festive", 3.5, &["dholak", "songs"], 10),
                ev("Mayun / Haldi", "pre_wedding", "Ubtan blessing ritual surrounded by family.", "Yellow / Marigold", 2.5, &["ubtan", "mayun"], 20),
                ev("Mehendi", "pre_wedding", "Vibrant evening of henna, dances, and celebratory dinner.", "Bright Festive / Greens & Golds", 4.5, &["henna", "dance"], 30),
                ev("Nikah & Khutbah", "ceremony", "Sacred marriage contract signing, prayers, and Mehr announcement.", "Modest Formal / Pastels", 2.5, &["nikah", "dua"], 40),
                ev("Rukhsati", "ceremony", "Emotional send-off as the couple departs.", "Bridal Formal", 1.5, &["rukhsati"], 50),
                ev("Walima", "reception", "Groom's family reception banquet and dinner.", "Formal Evening", 4.0, &["banquet", "dinner"], 60),
            ],
            checklist: vec![
                cl("Arrange dholak, floor bolsters & tea/snacks for Dholki", "logistics", "shared", Some("Dholki"), None, 10),
                cl("Prepare Ubtan paste, marigold florals & yellow dupatta for Mayun", "samagri", "shared", Some("Mayun / Haldi"), None, 20),
                cl("Book Mehendi artist & prepare favor trays/bangles", "vendor", "bride", Some("Mehendi"), None, 30),
                cl("Book Qazi / Imam & confirm Khutbah timing", "vendor", "shared", Some("Nikah & Khutbah"), None, 40),
                cl("Prepare Nikahnama contract, pen & confirm Mehr amount", "ritual", "shared", Some("Nikah & Khutbah"), None, 50),
                cl("Confirm IDs & presence of bride/groom witnesses (Gawah) & Wakil", "logistics", "shared", Some("Nikah & Khutbah"), None, 60),
                cl("Prepare Quran & red/gold dupatta for Rukhsati send-off", "ritual", "bride", Some("Rukhsati"), None, 70),
                cl("Finalize Walima banquet seating, dates/sweets & return gifts", "gifting", "groom", Some("Walima"), None, 80),
            ],
        },
        CulturalTemplate {
            id: "hindu_classic".to_string(),
            name: "Classic Hindu Wedding".to_string(),
            region_or_tradition: "Pan-Indian".to_string(),
            description: "Flexible core schedule covering Haldi, Mehendi, Sangeet, Baraat, Pheras, and Reception.".to_string(),
            events: vec![
                ev("Haldi", "pre_wedding", "Morning turmeric ceremony.", "Yellow / White", 2.5, &["turmeric"], 10),
                ev("Mehendi", "pre_wedding", "Henna & music gathering.", "Colorful Ethnic", 3.5, &["henna"], 20),
                ev("Sangeet", "pre_wedding", "Dance, music, and dinner.", "Cocktail Ethnic", 4.5, &["dance", "dj"], 30),
                ev("Baraat & Varmala", "ceremony", "Procession and garland exchange.", "Royal Ethnic", 1.5, &["baraat", "varmala"], 40),
                ev("Pheras", "ceremony", "Sacred fire ceremony and vows.", "Traditional Formal", 2.5, &["pheras"], 50),
                ev("Reception", "reception", "Evening banquet and celebration.", "Formal", 4.0, &["dinner"], 60),
            ],
            checklist: vec![
                cl("Prepare Haldi paste, brass bowls & marigold decor", "samagri", "shared", Some("Haldi"), None, 10),
                cl("Book Mehendi artist & confirm guest seating", "vendor", "bride", Some("Mehendi"), None, 20),
                cl("Finalize Sangeet DJ/playlist & family performance order", "vendor", "shared", Some("Sangeet"), None, 30),
                cl("Order fresh Varmala garlands & book Baraat band/dhol", "vendor", "shared", Some("Baraat & Varmala"), None, 40),
                cl("Book Pandit ji & verify Havan samagri list", "samagri", "shared", Some("Pheras"), None, 50),
                cl("Prepare Shagun envelopes & guest return gifts", "gifting", "shared", Some("Reception"), None, 60),
            ],
        },
        CulturalTemplate {
            id: "custom".to_string(),
            name: "Blank / Custom".to_string(),
            region_or_tradition: "Any Culture or Fusion".to_string(),
            description: "Start with an empty schedule and add your own events — ideal for fusion, interfaith, or minimalist weddings.".to_string(),
            events: vec![],
            checklist: vec![],
        },
    ]
}

pub fn find_template(id: &str) -> Option<CulturalTemplate> {
    let resolved = match id {
        "punjabi" => "punjabi_sikh",
        other => other,
    };
    all_templates().into_iter().find(|t| t.id == resolved)
}
