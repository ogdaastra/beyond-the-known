"""Writes manifest.json: the reference image list for REFERENCES.md.

Run: python3 docs/design/references/make_manifest.py
Game screenshots are official Steam store images (mood reference only, never shipped or traced).
Photos are Wikimedia Commons files under the licence listed per entry.
"""

import json
import pathlib
import urllib.parse

STEAM = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{app}/{ss}.600x338.jpg"

GAMES = [
    {
        "id": "subnautica",
        "title": "Subnautica",
        "app": 264710,
        "lesson": "Depth is the map. Colour, fog distance and light change with every band of "
        "depth, so the player always knows how deep and how far from safety they are. "
        "Bioluminescence is wayfinding at night and below the light.",
        "shots": [
            "ss_e182b6b20bb797500f9f63c561586d920d44e37c",
            "ss_970a13f246e33e0df26d93baf9f8e975732adb4b",
            "ss_5f2f2ea498cdc632cbffd6cf37c1a09670eb3272",
            "ss_cebc378d2f7bc78978c21db4e3c5e12ccd067349",
            "ss_0ace7f8b4350b8fbdd16345a76bc30545256e918",
            "ss_f0eeabe108c2bc2b3e370b9828fb280035b50db2",
            "ss_b28404f3d108cc15aebbb2c3d7cb17e587225662",
            "ss_623579a6693f6fc48033e619cacc4306f10eef15",
            "ss_9fdfcc7572ae22b4afa21e6de3b23c962ca5bb55",
            "ss_883a98ad56021ce409219e1b749818866b6115cd",
        ],
    },
    {
        "id": "outer-wilds",
        "title": "Outer Wilds",
        "app": 753640,
        "lesson": "Progress is knowledge, not gear. A small handcrafted world dense with clues, "
        "a ship's log that connects them, and strong silhouettes that read from far away. "
        "Warm light means safety; cold light means the unknown.",
        "shots": [
            "ss_ec95a283483f0438be40d033f08b9d956e748d54",
            "ss_09f0fa8d9b8d7da1408cf4e03303d896cbd9be18",
            "ss_c624a6b8edca0d451605592edd927dbcc14917a8",
            "ss_8683942f8d09eec32daeebe94867287424968f97",
            "ss_fe4a6504c49efa6e7cb9ecda7aeddb6f7451a2cc",
        ],
    },
    {
        "id": "no-mans-sky",
        "title": "No Man's Sky",
        "app": 275850,
        "lesson": "A bold sky colour sets the mood of a whole biome, and flora reads by "
        "silhouette first. Take the confident palettes, avoid the procedural sameness: "
        "every place in our game is handcrafted.",
        "shots": [
            "7d45478fbac8b1a41172adf8e598784a7d04b41d/ss_7d45478fbac8b1a41172adf8e598784a7d04b41d",
            "53afb343452e839000d5eab38d0656fcdad9547b/ss_53afb343452e839000d5eab38d0656fcdad9547b",
            "6c2ddcffe192b0e155a69aa2a1dd3f33b863033d/ss_6c2ddcffe192b0e155a69aa2a1dd3f33b863033d",
            "e9a343b9aaa51b91e14d1cbdf4b8dd11305f1377/ss_e9a343b9aaa51b91e14d1cbdf4b8dd11305f1377",
            "cad26f1dc67d28327ccdabeecb68d5006ad5639b/ss_cad26f1dc67d28327ccdabeecb68d5006ad5639b",
            "01a92e57a23e2196021091ccfa3e3eacb2c44639/ss_01a92e57a23e2196021091ccfa3e3eacb2c44639",
        ],
    },
    {
        "id": "abzu",
        "title": "ABZÛ",
        "app": 384190,
        "lesson": "Underwater can be bright and saturated, not murky. Schools of creatures give "
        "motion and scale; shafts of light and a clear gradient from surface to depth do "
        "the rest with simple geometry.",
        "shots": [
            "ss_b1038245a188f63c24a8112b7a36311e3d851935",
            "ss_47a6412b84130bb2c5508b0e34365ff12263bed3",
            "ss_9ad3c0fba255bf54bbe4c6db2aa96a0d8acca892",
            "ss_71b3809eb957c8af9d43ef9d282f7ef3267d73db",
            "ss_d47acc2f4600310d41d966a55752948692891eaa",
            "ss_b5138022d32b69aa5157630dee665433934017d7",
        ],
    },
    {
        "id": "the-witness",
        "title": "The Witness",
        "app": 210970,
        "lesson": "Flat colour fields and clean shapes beat texture detail. Landmarks are "
        "visible from almost anywhere, and the environment itself teaches the rules "
        "without words.",
        "shots": [
            "ss_9c73ac83c8acfb69db6166f239fdba2ffa099b32",
            "ss_6a7964a4dede8ad7d8b4e413e8b291defbbaa55b",
            "ss_583fdbf6aa66a179d60a2261bab7b10c102e36e8",
            "ss_05033717114ac8a697fbf45c149d26bb1cfc6893",
            "ss_86c4e2f0fd7cc62d3bfbc4a6cd8f7423650610bb",
            "ss_fabb0939200a1f2bbb40b775c8e07645f21dc44a",
        ],
    },
    {
        "id": "firewatch",
        "title": "Firewatch",
        "app": 383870,
        "lesson": "Layered silhouettes and two-tone gradients give huge depth cheaply. One "
        "limited palette per time of day; atmosphere carries the emotion.",
        "shots": [
            "ss_80432f2d4f4192017115c23e7dff090df95b204a",
            "ss_c7e16bc8d5a6d40ab1f7c339395d26d8f6eb57ff",
            "ss_570bc87288b5ab4e235ba270e1d2ae30312d5b82",
            "ss_eb64648f294463df89e55f9363cdf159aebcf11e",
            "ss_4b9d67ae2af0da570d03731d93b095d0203b973d",
            "ss_634d9b9352169125aec4cbf8b7834a18f9992eeb",
            "ss_579625fc1a86097d03b5e07195cca84e34a06fb9",
        ],
    },
    {
        "id": "sable",
        "title": "Sable",
        "app": 757310,
        "lesson": "Line and flat colour with huge negative space. Ruins and wrecks tell the "
        "history of the place; the player reads it by looking.",
        "shots": [
            "ss_f7cf5d40340dfcfc534daff63be314fdbb9e6817",
            "ss_dbe1b07f58393b56c20e9ac031442e1e161fa989",
            "ss_cad83dc56ce2d4e690df7d31eac8346db25baa9d",
            "ss_2a01e59f6610eb3fab65d17bc16f09430009db42",
            "ss_b8cac63ad21d78bbce72255fa607b1a27d3b5228",
        ],
    },
    {
        "id": "heavens-vault",
        "title": "Heaven's Vault",
        "app": 774201,
        "lesson": "Understanding an unknown script by context: the player makes guesses, the "
        "journal records them, and later evidence confirms or overturns them.",
        "shots": [
            "ss_48675af862282e17122a978c938d45fcf0513f67",
            "ss_09cf5bfbf83dd563fc24491eca9baade0da2a0c5",
            "ss_2972cfcc72f53db9241773466f13d0601b3856d2",
            "ss_6ff3c8f989b1e476eb11722d177490dca77c62c5",
            "ss_3affea332f51a95c51cd521513b23df16ace67b1",
            "ss_96ecad4989d073b8c5a92e91527baa71c85e5350",
        ],
    },
    {
        "id": "myst",
        "title": "Myst",
        "app": 1255560,
        "lesson": "Mechanisms that explain themselves to careful observation. Every machine "
        "looks like it does something, and notes in the world point at how.",
        "shots": [
            "ss_5d8c01be7f86daeff25aada94b6f2defec2e487e",
            "ss_254d4b2d3432e24df05a737fb64cc41ff1692f64",
            "ss_749f09c0da139a3dcd0085ff6e08e6c645ef5515",
            "ss_73211ba42e9e2c13ea81d8a410c3dc46093ba4fb",
            "ss_fdc850f5977f44b433613dc94c03b3deb3b973d1",
        ],
    },
    {
        "id": "journey",
        "title": "Journey",
        "app": 638230,
        "lesson": "One landmark on the horizon pulls the player across the whole game. "
        "Wordless storytelling, glinting sand, cloth that moves: few elements, done well.",
        "shots": [
            "ss_d4c7bfb15df749b78b6957320a4a23d71d531858",
            "ss_c7741b2d22bdd5e5765816c9ef1b1e675616ce81",
            "ss_040366eaf8bdf1dfb5a16ba5e503742ce96f2f6d",
            "ss_ed77e7844e32c4cb181ce585fa1a368285c66ec5",
            "ss_90dde9d4701385c7c7ffe22569ed1855b118ea4c",
            "ss_e6d90f4cc1ce3ea73f1952d6d6f9c7e6e8657e0d",
            "ss_678009919bc0a5876ec7f4e60e8ec3070c090b58",
        ],
    },
]

# (topic, alien use, [(commons file name, author, licence, scaled)]).
# scaled=False means the original is small enough to fetch as is.
PHOTOS = [
    (
        "Basalt columns",
        "Natural geometry that looks built: piers, stepping stones and 'is this made?' doubt.",
        [
            ("Basalt_columns_on_the_Giant's_Causeway_-_geograph.org.uk_-_2392156.jpg", "Rod Allday", "CC BY-SA 2.0", False),
            ("Basalt_Columns_at_Giant's_Causeway_in_Northern_Ireland_-_geograph_5571889.jpg", "David Dixon", "CC BY-SA 2.0", False),
            ("County_Antrim_-_Giant's_Causeway_-_Grand_Causeway_-_Uneven_Basalt_Columns_-_geograph.org.uk_-_3987835.jpg", "Suzanne Mischyshyn", "CC BY-SA 2.0", False),
        ],
    ),
    (
        "Kelp forest",
        "Vertical underwater growth, light shafts and hanging forms below bridges.",
        [
            ("Kelp_forest.jpg", "Kip Evans (NOAA)", "Public domain", False),
            ("Kelp_Forest_-_MBA_-_DSC06954.JPG", "Daderot", "CC0", True),
            ("Kelp_forest_at_Strawberry_Rocks_PC013138.jpg", "Peter Southwood", "CC BY-SA 3.0", True),
        ],
    ),
    (
        "Slot canyons",
        "Narrow skylights, carved flowing walls, a single beam of light as a goal.",
        [
            ("USA_Antelope-Canyon.jpg", "Lucas Löffler", "Public domain", True),
            ("Lower_Antelope_Canyon_478.jpg", "Meckimac", "CC BY-SA 3.0", True),
            ("Upper_antelope_canyon_light_beam_page_arizona_-_Flickr_-_Mferbfriske.jpg", "Mferbfriske", "CC BY-SA 2.0", True),
        ],
    ),
    (
        "Tufa towers",
        "Pale mineral spires standing out of still water: shoreline silhouettes.",
        [
            ("Mono_lake_tufa.JPG", "Brocken Inaglory", "CC BY-SA 3.0", True),
            ("Tufa_towers_on_Mono_Lake_shore-1000px.jpeg", "Mav (English Wikipedia)", "CC BY-SA 3.0", True),
            ("Tufa_Towers_at_Mono_Lake.jpeg", "Samartur", "CC BY-SA 3.0", True),
        ],
    ),
    (
        "Travertine terraces",
        "Salt-pale stepped shelves holding shallow pools: terraced basins and flow.",
        [
            ("TR_Pamukkale_White_Terraces_asv2020-02_img16.jpg", "A.Savin", "FAL", True),
            ("The_travertine_terraces_of_Pamukkale_4.jpg", "Slyronit", "CC BY-SA 4.0", True),
            ("Travertine_terraces_-_Pamukkale,_Denizli_Province,_Turkey_-_October_6,_2025.jpg", "Giorgio Galeotti", "CC BY-SA 4.0", True),
        ],
    ),
    (
        "Sandstone pillars",
        "Towering stacks fading into haze: three value groups and interrupted skylines.",
        [
            ("Sandstone_spire_forest_Zhangjiajie_Hunan.jpg", "Lianguanlun", "CC BY 4.0", True),
            ("Piliers_de_grès_des_monts_Tianzi,_Zhangjiajie_(2026).jpg", "ICOLEF / visualtravelguide.com", "CC BY-SA 4.0", True),
            ("Pilier_rocheux_couronné_de_pins,_monts_Tianzi_(2026).jpg", "ICOLEF / visualtravelguide.com", "CC BY-SA 4.0", True),
        ],
    ),
    (
        "Dragon's blood trees",
        "Real plants that already look alien: umbrella canopies and bare branching.",
        [
            ("Dragonblood_tree_in_Socotra_2.jpg", "Alex38", "CC BY 4.0", True),
            ("Dragon_blood_tree_forest,_Socotra,_Yemen.jpg", "Valerian Guillot", "CC BY 2.0", True),
            ("Socotra_dragon_tree.JPG", "Boris Khvostichenko", "CC BY-SA 4.0", True),
        ],
    ),
    (
        "Bioluminescence",
        "Living light at night: glowing edges in water as clues and wayfinding.",
        [
            ("Bioluminescent_dinoflagellates.jpg", "catalano82", "CC BY 2.0", True),
            ("Dinoflagellate_bioluminescence_2.jpg", "Mike", "CC BY-SA 2.0", True),
        ],
    ),
    (
        "Desert rock massifs",
        "Huge dark masses over warm sand: scale, shade and the long walk between.",
        [
            ("Wadi_Rum_03.jpg", "Bernard Gagnon", "CC BY-SA 3.0", True),
            ("Wadi_Rum_04.jpg", "Bernard Gagnon", "CC BY-SA 3.0", True),
            ("Wadi_Rum_BW_6.JPG", "Berthold Werner", "CC BY-SA 3.0", True),
        ],
    ),
    (
        "Hoodoos",
        "Fluted, banded spires in an amphitheatre: erosion that reads as history.",
        [
            ("Bryce_Canyon_Hoodoos.jpg", "Jon Zander", "CC BY-SA 3.0", True),
            ("Hoodoos_in_the_Bryce_Canyon_National_Park.jpg", "Michael Gäbler", "CC BY 3.0", True),
            ("USA_10654_Bryce_Canyon_Luca_Galuzzi_2007.jpg", "Luca Galuzzi", "CC BY-SA 2.5", True),
        ],
    ),
    (
        "Sea stacks at dusk",
        "Dark silhouettes against a pale horizon: the dawn and dusk sky studies.",
        [
            ("Haystack_Rock_silhouetted_at_dusk,_Pacific_City,_Oregon.jpg", "Z3lvs", "CC0", True),
            ("Stacks_west_of_Hermaness_Hill_at_dusk_-_geograph.org.uk_-_5471861.jpg", "Mike Pennington", "CC BY-SA 2.0", True),
            ("Dusk_on_Gjende,_Norway_-_Flickr_-_Gael_Varoquaux.jpg", "Gael Varoquaux", "CC BY 2.0", True),
        ],
    ),
]


def commons_urls(name: str, scaled: bool) -> tuple[str, str]:
    import hashlib

    md5 = hashlib.md5(name.encode("utf-8")).hexdigest()
    q = urllib.parse.quote(name)
    base = f"https://upload.wikimedia.org/wikipedia/commons/{md5[0]}/{md5[:2]}/{q}"
    thumb = f"https://upload.wikimedia.org/wikipedia/commons/thumb/{md5[0]}/{md5[:2]}/{q}/960px-{q}"
    page = f"https://commons.wikimedia.org/wiki/File:{q}"
    return (thumb if scaled else base), page


def main() -> None:
    out = {"games": [], "photos": []}
    for g in GAMES:
        out["games"].append(
            {
                "id": g["id"],
                "title": g["title"],
                "store": f"https://store.steampowered.com/app/{g['app']}/",
                "lesson": g["lesson"],
                "images": [
                    {"file": f"games/{g['id']}-{i + 1:02d}.jpg", "src": STEAM.format(app=g["app"], ss=s)}
                    for i, s in enumerate(g["shots"])
                ],
            }
        )
    for i, (topic, use, files) in enumerate(PHOTOS):
        slug = topic.lower().replace("'", "").replace(" ", "-")
        imgs = []
        for j, (name, author, lic, scaled) in enumerate(files):
            src, page = commons_urls(name, scaled)
            imgs.append(
                {
                    "file": f"photos/{slug}-{j + 1:02d}.jpg",
                    "src": src,
                    "page": page,
                    "author": author,
                    "licence": lic,
                }
            )
        out["photos"].append({"id": slug, "title": topic, "use": use, "images": imgs})
    path = pathlib.Path(__file__).with_name("manifest.json")
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {path} ({sum(len(g['images']) for g in out['games'])} game shots, "
          f"{sum(len(p['images']) for p in out['photos'])} photos)")


if __name__ == "__main__":
    main()
