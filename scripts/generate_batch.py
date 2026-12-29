#!/usr/bin/env python3
"""
Generator wsadowy grafik 2D Cartoon dla aplikacji "Mój Plecaczek"
Wymaga: pip install google-genai pillow
Uruchomienie:
    export GEMINI_API_KEY="AIzaSy..."
    python scripts/generate_batch.py
"""

import os
import sys
from pathlib import Path

try:
    from google import genai
    from google.genai import types
except ImportError:
    print("Brak biblioteki google-genai. Zainstaluj:")
    print("pip install google-genai pillow")
    sys.exit(1)

API_KEY = os.getenv("GEMINI_API_KEY")
if not API_KEY:
    print("BŁĄD: Ustaw zmienną środowiskową GEMINI_API_KEY:")
    print("export GEMINI_API_KEY='Twój_Klucz_Gemini'")
    sys.exit(1)

OUTPUT_DIR = Path(__file__).resolve().parent.parent / "public" / "items"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

PROMPTS = [
    # Narzędzia & Akcesoria
    {
        "filename": "scyzoryk.jpg",
        "prompt": "A classic red Swiss army multi-tool pocket knife (scyzoryk turystyczny) resting angled in a dynamic 3/4 perspective view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: Iconic glossy cherry-red rounded handle scales with a subtle clean white shield cross emblem on the side. The main stainless-steel knife blade is neatly unfolded, along with a small pair of folding scissors and a tiny can opener/corkscrew partially visible. Bold clean dark ink outlines, smooth flat cel-shading with bright shiny metallic blade highlights and reflections. Centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. No human hands, no text, no watermark."
    },

    # Grupa A: Obuwie
    {
        "filename": "buty_trekkingowe.jpg",
        "prompt": "A pair of modern mountain trekking hiking shoes angled in 3/4 view in a charming 2D cartoon cel-shaded animation series style. Features: charcoal grey and olive green technical body, black protective rubber toe cap (otok), athletic ergonomic lugged rubber sole, vibrant safety orange trekking laces with speed hooks, and a heel pull loop. Clean bold dark ink outlines, flat cel-shading with crisp highlights, Bluey and Gravity Falls aesthetic. Isolated on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. No feet, no human, no text, no watermark."
    },
    {
        "filename": "klapki.jpg",
        "prompt": "A pair of lightweight summer pool and beach slide sandals (klapki) laid out side by side in a charming 2D cartoon cel-shaded animation series style. Features: flexible molded EVA foam, ergonomically contoured footbed with subtle non-slip texture, broad comfortable strap across the midfoot. Color: cheerful ocean azure blue or summer turquoise. Clean bold dark ink outlines, smooth cel-shading, pure solid flat white background (#ffffff) with soft drop shadow underneath. No feet, no text, no watermark."
    },
    {
        "filename": "kapcie.jpg",
        "prompt": "A pair of cozy, fluffy indoor house slippers (papucie domowe) with fully enclosed rounded toes and closed back for a young child, placed side by side angled in 3/4 view in a charming 2D cartoon cel-shaded animation series style. NOT sandals, NOT flip-flops, NOT open toes. Features: ultra-soft plush pink fleece material with white faux-fur fleece lining around the ankle opening, a cute little embroidered golden sleeping star on the top of each slipper, and a thick flat soft non-slip sole. Clean bold dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow. No feet, no human, no watermark."
    },
    {
        "filename": "kapcie_dorosli.jpg",
        "prompt": "A pair of comfortable classic slip-on mule house slippers for adults laid side by side in 3/4 view in a charming 2D cartoon cel-shaded animation series style. Features: dark navy blue felt upper with soft cream fleece lining and piped collar, a small subtle silver embroidered star motif, and a durable flat indoor foam rubber sole. Clean bold dark ink outlines, smooth cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No feet, no text, no watermark."
    },
    {
        "filename": "skarpetki.jpg",
        "prompt": "A cheerful pair of clean, completely unfolded cotton crew socks laid flat side-by-side at a cozy 3/4 perspective angle, in a 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: High-quality soft woven combed cotton in warm heather-grey fabric, with vibrant contrasting sunny-yellow or turquoise-blue reinforced heel cups, toe caps, and ribbed top cuffs. Subtle ribbed texture along the ankles, gentle organic fabric curves. Bold dark ink outlines, smooth flat cel-shading with soft highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty socks (no human feet), no text, no watermark."
    },
    {
        "filename": "skarpety_narciarskie.jpg",
        "prompt": "A pair of technical high-cut thermal ski snow socks standing upright side-by-side at a 3/4 angle, in a 2D cartoon cel-shaded animation series style. Features: Thick warm merino-wool knit in deep navy and cobalt blue with protective ergonomic padded zones on the shins, heels, and toes in bright neon-lime green. Bold dark ink outlines, flat cel-shading, pure solid flat white background (#ffffff) with soft drop shadow. No feet, no text."
    },

    # Grupa B: Koce
    {
        "filename": "koc_pleciony.jpg",
        "prompt": "A cozy, luxurious wool tartan plaid throw blanket (pled) completely unfolded and laid out flat in full rectangular view with soft fringe tassels along both ends, in a charming 2D cartoon cel-shaded animation series style. Pattern: rich classic tartan plaid in deep forest green, navy blue, and warm burgundy lines. Clean bold dark ink outlines, smooth flat cel-shading, soft fabric drape. Centered on a pure solid flat white background (#ffffff) with a soft subtle drop shadow underneath. No text, no watermark."
    },
    {
        "filename": "koc_czarny.jpg",
        "prompt": "A cozy, thick solid deep jet-black fleece travel and car blanket, completely unfolded and laid out flat in full rectangular view in a charming 2D cartoon cel-shaded animation series style. Features: rich jet black soft fleece fabric with visible plush thickness and subtle charcoal grey highlights along the edges so the black form and depth are clearly visible and defined. Clean bold dark ink outlines, smooth cel-shading, Bluey and Gravity Falls aesthetic. Centered on a pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. No patterns, no stripes, no text, no watermark."
    },
    {
        "filename": "kocyk_tymek.jpg",
        "prompt": "A tender and soft baby knit blanket completely unfolded and laid out flat in full view, in a charming 2D cartoon cel-shaded animation series style. Features: delicate honeycomb waffle knit texture, soft soothing pastel sage mint or warm oatmeal cream cotton. Clean bold dark ink outlines, cozy and sweet Bluey aesthetic. Isolated on a pure solid flat white background (#ffffff) with a soft subtle drop shadow underneath. No baby, no text, no watermark."
    },

    # Grupa C: Napoje, Higiena & Apteczka
    {
        "filename": "bidon.jpg",
        "prompt": "A modern translucent tritan sports water bottle standing upright in a charming 2D cartoon cel-shaded animation series style. Features: clear water level visible inside with subtle volume measurement lines, leakproof flip-top cap with drinking spout, safety latch, and a flexible silicone carrying loop strap. Color: smoky seafoam teal body with a coral-pink accent push button. Clean bold dark ink outlines, smooth flat cel-shading with shiny reflections. Centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No text, no logo, no watermark."
    },
    {
        "filename": "krem_opalanie.jpg",
        "prompt": "A sunny bottle of high-protection sun lotion sunscreen with a dispenser pump, in a charming 2D cartoon cel-shaded animation series style. Bottle color: warm canary yellow and bright orange with a soft sky-blue cap. Features a cute smiling sun icon badge on the front and a clear 'SPF 50' text label. Next to the bottle is a tiny dollop of smooth white moisturizing sunscreen cream. Clean bold dark ink outlines, flat cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow. No gibberish words, no watermark."
    },
    {
        "filename": "lekarstwa.jpg",
        "prompt": "A compact travel first-aid medical kit pouch with pills, in a charming 2D cartoon cel-shaded animation series style. Features: a vibrant red zippered canvas pouch with a clean bold white medical first-aid cross on the front. Sitting neatly next to the pouch is a silver foil blister pack with colorful capsules (half blue, half white). Clean bold dark ink outlines, smooth cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No text, no brand, no watermark."
    },
    {
        "filename": "pomadka.jpg",
        "prompt": "A moisturizing cosmetic lip balm stick for kids standing upright with its cap placed neatly beside it, in a charming 2D cartoon cel-shaded animation series style. The twist-up tube reveals the smooth, slanted tip of glossy peach-honey colored lip balm. Pastel coral and mint container. Clean bold dark ink outlines, smooth cel-shading with soft highlights, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No text, no watermark."
    },
    {
        "filename": "rekawiczki_rowerowe.jpg",
        "prompt": "A pair of modern fingerless cycling gloves (sportowe rękawiczki rowerowe bez palców) resting side by side at a dynamic 3/4 perspective angle, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: Fingerless cut with neat reinforced finger openings and small pull-off loops between fingers. Sporty design: Breathable athletic stretch Lycra mesh on the upper back in energetic electric blue and dark charcoal grey, with subtle neon lime-green accent stripes. Adjustable Velcro wrist strap with a small textured pull tab. One glove is slightly tilted to reveal the palm side with ergonomic shock-absorbing gel padding cushions and non-slip silicone grip patterns. Bold clean dark ink outlines, smooth flat cel-shading, vibrant colors with crisp highlights. Centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty gloves: No human hands, no person, no text, no watermark."
    },
    {
        "filename": "bluza_marek.jpg",
        "prompt": "A stylish men's casual pullover crewneck sweatshirt laid out neatly in a clean front-facing flat-lay view with slight 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: classic crewneck round ribbed neckline with V-stitch detail, NO hood, NO zipper, raglan sleeves, ribbed cuffs and hem. Color: rich forest pine green body with dark olive-charcoal raglan sleeves and double horizontal cream-white athletic stripes across the chest. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty garment, no text, no watermark."
    },
    {
        "filename": "bluza_kaptur_marek.jpg",
        "prompt": "A classic, modern men's pullover hooded sweatshirt (hoodie) laid out neatly in a clean front-facing flat-lay view with gentle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: structured double-layer hood resting around the neckline, NO zipper, heather charcoal-slate grey soft cotton fleece with darker graphite-grey inner hood lining, matching braided drawstrings with dark metal aglets, classic front kangaroo pouch pocket with double-stitched seams, ribbed cuffs and hem. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty garment, no text, no watermark."
    },
    {
        "filename": "sweter_marek.jpg",
        "prompt": "A classic, stylish men's warm knitted crewneck sweater laid out neatly in a clean front-facing flat-lay view with slight 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: adult men's tailored crewneck silhouette with round ribbed neckline, ribbed cuffs and bottom hem, NO shoulder buttons, NO hood, NO zipper. Color: rich deep burgundy merlot-wine merino wool knit with subtle vertical cable-knit braid columns down the front and gentle ribbed texture. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty garment, no text, no watermark."
    },
    {
        "filename": "plaszcz_marek.jpg",
        "prompt": "An elegant, tailored men's classic single-breasted Chesterfield wool overcoat laid out neatly in a clean front-facing view with subtle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: knee-length silhouette, structured shoulders, buttoned cuff tabs, warm camel tan-ochre wool felt with dark slate-navy silky inner lining, notched lapels, three dark espresso-brown buttons neatly fastened in a straight vertical column down the front center placket, welted chest pocket, two hip flap pockets. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle oval grey drop shadow underneath. Empty garment, no human, no text, no watermark."
    },
    {
        "filename": "kurtka_marek.jpg",
        "prompt": "A classic, masculine men's everyday quilted winter puffer jacket laid out neatly in a clean front-facing view with subtle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: waist-to-hip length insulated puffer jacket with horizontal quilted baffles across torso and sleeves, matte deep petrol-teal / dark steel-blue outer shell, matte charcoal-black center zipper, stand-up collar with attached hood and dark charcoal inner lining, two angled zippered hand pockets, vertical zippered left chest pocket, elastic-bound cuffs. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle oval grey drop shadow underneath. Empty garment, no human, no text, no watermark."
    },
    {
        "filename": "kurtka_ania.jpg",
        "prompt": "A cute, practical young girl's hooded waterproof all-weather rain jacket laid out neatly in a clean front-facing view with subtle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: waist-to-hip length zippered hooded rain/shell jacket, cozy hood with visor peak lined in sunny pastel yellow, full-length sunny butter-yellow zipper with rounded pull, two angled front flap/zippered pockets, elastic cuffs with light-grey reflective stripes, a few tiny glossy water droplets beaded on the shoulder/sleeve. Color: cheerful sky-blue / aqua-turquoise outer shell with mint-teal trim (NO pink). Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle oval grey drop shadow underneath. Empty garment, no child, no text, no watermark."
    },
    {
        "filename": "bluza_aga.jpg",
        "prompt": "A cozy women's casual pullover crewneck sweatshirt laid out neatly in a clean front-facing flat-lay view with gentle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: relaxed silhouette, round ribbed neckline, dropped shoulders, wide ribbed cuffs and hem, NO hood, NO zipper. Color: warm dusty rose cotton fleece with contrasting cream-oatmeal ribbed trim and a tiny embroidered cream botanical leaf motif on the left chest. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty garment, no text, no watermark."
    },
    {
        "filename": "bluza_ania.jpg",
        "prompt": "A cheerful girl's casual pullover crewneck sweatshirt laid out neatly in a clean front-facing flat-lay view with gentle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: classic kids' crewneck sweatshirt with round ribbed collar, cuffs, and hem, NO hood, NO zipper. Color: playful pastel color-block with sky-mint turquoise body, lilac-lavender sleeves, sunny butter-yellow ribbed trim, and a cute embroidered smiling golden star with tiny pastel rainbow patch on the chest. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty garment, no text, no watermark."
    },
    {
        "filename": "bluza_tymek.jpg",
        "prompt": "An adorable baby/toddler casual pullover crewneck sweatshirt laid out neatly in a clean front-facing flat-lay view with gentle 3D volume, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: classic soft baby crewneck sweatshirt with round ribbed collar, cuffs, and bottom hem, plus two tiny round wooden buttons on the left shoulder seam, NO hood, NO zipper. Color: warm honey-amber mustard yellow body with soft pastel sky-blue sleeves, cream ribbed trim, and a cute embroidered smiling baby bear cub face patch on the chest. Bold clean dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with a soft subtle grey drop shadow underneath. Empty garment, no baby, no text, no watermark."
    },
    {
        "filename": "sukienka_aga.jpg",
        "prompt": "A glamorous, feminine, fitted little black wrap mini dress (mała czarna kopertowa) laid out neatly in a clean front-facing view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: plunging V-neckline wrap bodice, long slim sleeves, cinched waist tie sash with a small gold accent ring, and an asymmetric tulip wrap mini skirt hem. Color: sleek midnight black silk with slate-grey cel-shaded highlights. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "sukienka_ania.jpg",
        "prompt": "An adorable children's knee-length skater dress for a young girl laid out neatly in a clean front-facing flat-lay view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: white Peter Pan collar, short puff sleeves, gathered flared skirt, sunny pastel yellow bow at the waist. Color: fresh sky-blue with white polka dots (NO pink). Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "spodniczka_aga.jpg",
        "prompt": "A chic, feminine high-waisted women's fitted black faux-leather wrap mini skirt laid out neatly in a clean front-facing view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: sleek asymmetrical front wrap edge with subtle slit, high waistband, gold metal buckle and stud accent. Color: deep glossy black leather with slate-grey cel-shaded highlights. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "spodniczka_ania.jpg",
        "prompt": "A cute children's pleated skater skirt for a young girl laid out neatly in a clean front-facing flat-lay view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: striped elastic waistband, small sunny yellow bow, ruffled flounce hem. Color: fresh pastel mint-aqua and sky-blue plaid pattern (NO pink). Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "koszula_biala.jpg",
        "prompt": "A crisp classic men's long-sleeve white button-down dress shirt laid out neatly in a clean front-facing flat-lay view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: pointed dress collar, button placket, left chest pocket, buttoned cuffs, subtle cool sky-blue/silver-grey cel shadows. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "koszula_czarna.jpg",
        "prompt": "A sleek modern men's long-sleeve jet-black button-down dress shirt laid out neatly in a clean front-facing flat-lay view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: pointed dress collar, sleek dark buttons, buttoned cuffs, crisp slate-grey cel-shaded highlights. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "koszula_kolor.jpg",
        "prompt": "A vibrant solid-colored men's long-sleeve button-down dress shirt laid out neatly in a clean front-facing flat-lay view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: pointed dress collar, left chest pocket, matching buttons, buttoned cuffs, solid vibrant cornflower sky-blue fabric (NO plaid, NO check, NO stripes, solid plain color). Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "marynarka.jpg",
        "prompt": "A stylish men's tailored single-breasted slate-navy blazer jacket laid out neatly in a clean front-facing view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: notched lapels, two warm brown buttons, breast pocket with pastel pocket square, hip flap pockets, light sky-blue lining, NO trousers, NO tie. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "garnitur.jpg",
        "prompt": "A complete classic men's two-piece formal dark charcoal-navy suit (jacket with notched lapels, crisp white shirt collar/cuffs, burgundy tie, and matching creased trousers below) laid out together in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty outfit, no human, no text, no watermark."
    },
    {
        "filename": "buty_eleganckie.jpg",
        "prompt": "A pair of classic polished men's cognac chestnut-brown leather Oxford cap-toe dress shoes placed side by side in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: thin laces, subtle brogue stitching, stacked wooden-brown heel, glossy highlights. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty shoes, no text, no watermark."
    },
    {
        "filename": "szpilki.jpg",
        "prompt": "A pair of elegant women's glossy ruby-crimson red patent leather pointed-toe stiletto high-heel pumps placed side by side in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty shoes, no text, no watermark."
    },
    {
        "filename": "kozaki.jpg",
        "prompt": "A pair of stylish women's tall knee-high caramel-chestnut brown leather boots standing upright side by side in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: low block heel, brass ankle buckle strap, side zipper detail. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty boots, no text, no watermark."
    },
    {
        "filename": "botki.jpg",
        "prompt": "A pair of chic women's sleek black leather Chelsea ankle boots (botki damskie za kostkę) standing side by side angled in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: ankle-height shaft with vertical front-side split cuff seam, matte black elastic side gore panel at the top ankle, rear pull-loop with tiny gold stud, almond toe, low black block heel with a signature horizontal metallic gold trim bar along the heel welt, crisp slate-grey cel-shaded highlights. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty boots, no text, no watermark."
    },
    {
        "filename": "smoczek.jpg",
        "prompt": "A cute baby pacifier (smoczek niemowlęcy) resting angled in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: ergonomic pastel sky-blue butterfly shield with vent holes, translucent warm amber-yellow silicone nipple, sunny yellow center dome with a tiny orange star emblem, and a cream-yellow grab ring in front. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No baby, no text, no watermark."
    },
    {
        "filename": "butelka_mleka.jpg",
        "prompt": "A cute baby milk feeding bottle standing upright with its protective clear cap resting neatly beside it, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: ergonomic clear bottle filled halfway with creamy warm milk, blue ml scale ticks, pastel sky-blue ribbed screw collar, soft amber silicone baby nipple on top. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No baby, no text, no watermark."
    },
    {
        "filename": "bbox.jpg",
        "prompt": "An iconic toddler weighted-straw sippy cup (bidon b.box) standing upright in front 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: translucent cup body with water and ml ticks, dual ergonomic curved teal side handles, teal dome lid with open coral flip-cover and sipping straw, plus internal silicone straw reaching a coral weighted ball at the bottom. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No baby, no text, no watermark."
    },
    {
        "filename": "sliniaczek.jpg",
        "prompt": "A cute pastel mint-green silicone baby bib with a curved crumb-catcher pocket along the bottom, laid out neatly in front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: rounded U-neck strap with snap buttons and a cheerful smiling baby chick emblem on the chest. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No baby, no text, no watermark."
    },
    {
        "filename": "rozek_niemowlecy.jpg",
        "prompt": "A cozy quilted baby swaddle wrap blanket (rożek niemowlęcy / becik) completely unfolded and laid out flat open so the full square shape and soft ribbon ties are clearly visible, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: warm cream outer cotton with tiny sky-blue stars and soft sky-blue inner lining visible across the open interior. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No baby, no text, no watermark."
    },
    {
        "filename": "grzebien.jpg",
        "prompt": "A classic amber tortoiseshell pocket hair comb angled in a dynamic 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: smooth rounded spine with hanging eyelet, wide teeth on left half, fine teeth on right half, glossy highlights. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No human, no text, no watermark."
    },
    {
        "filename": "szczotka_wlosow.jpg",
        "prompt": "A cute oval paddle hairbrush angled in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: mint-teal ergonomic body, coral soft-touch handle with eyelet, cushioned coral bristle pad with white ball-tip bristles. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. No human, no text, no watermark."
    },
    {
        "filename": "majtki_marek.jpg",
        "prompt": "A pair of classic men's royal-cobalt blue cotton boxer briefs laid out flat, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: dark charcoal elastic waistband with light blue stripe, contoured front pouch seams, crisp stitching. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "kapielowki_marek.jpg",
        "prompt": "A pair of sporty men's fitted dark navy-teal swimming trunks (męskie kąpielówki) laid out neatly front-facing, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: athletic mid-thigh fitted swim trunk cut, vibrant cyan-turquoise diagonal racing stripes on both outer sides, safety-orange leg trim piping, and a tied white-and-orange athletic drawstring bow at the front center. Bold clean dark ink outlines, smooth flat cel-shading, pure white background (#ffffff) with soft oval grey drop shadow. Empty garment, no human, no text, no watermark."
    },
    {
        "filename": "guma_narciarska_marek.jpg",
        "prompt": "A men's alpine ski racing speed suit (guma narciarska) paired side-by-side with black windstopper ski training shorts (spodenki windstopper), in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Left item: full-body one-piece form-fitting speed suit with stand-up collar, front white zipper, jet-black torso/hips/thighs, white curved side torso panels and upper sleeves, and vibrant bright safety-orange forearms with thumb-loop cuffs and lower legs/calves. Right item: matte charcoal-black knee-length windstopper ski race shorts with padded side panels, full-length side zippers with bright orange zipper pulls and piping, and snap-button waist. Bold clean dark ink outlines, smooth flat cel-shading, pure white background (#ffffff) with soft horizontal grey drop shadow. Empty garments, no human, no text, no watermark."
    },
    {
        "filename": "majtki_ania.jpg",
        "prompt": "A cute pair of girl's pastel sky-blue cotton briefs with tiny white polka dots laid out flat, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: sunny yellow elastic waistband with a tiny yellow bow, soft cream piped leg trim. Bold clean dark ink outlines, pure white background (#ffffff) with soft drop shadow. Empty garment, no text, no watermark."
    },
    {
        "filename": "okulary_aga.jpg",
        "prompt": "A pair of chic women's narrow rectangular glossy black acetate sunglasses angled in 3/4 view (Prada-inspired geometric silhouette), in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: slim horizontal beveled jet-black frames, thick sculpted temple arms tapering to curved ear tips, dark charcoal-tinted lenses with clean diagonal glossy highlights. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. No logos, no text, no watermark."
    },
    {
        "filename": "loki_toki.jpg",
        "prompt": "A cheerful pair of kids' handheld walkie-talkies (loki-toki) standing side by side angled in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: one teal-turquoise with yellow accents and one coral-orange with sky-blue accents, stubby rubber antennas, glowing cyan LCD screens with signal bars, speaker grilles, chunky side PTT buttons, and tiny blue signal arcs above. Bold dark ink outlines, pure white background (#ffffff) with soft drop shadow. No text, no watermark."
    },
    {
        "filename": "baterie_aa_aaa.jpg",
        "prompt": "A neat set of AA and AAA batteries standing upright side by side angled in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: 2 taller thicker teal-emerald and dark charcoal AA batteries on the left with copper positive caps, and 2 shorter slimmer sky-blue/amber and charcoal AAA batteries on the right with metallic caps, clean simple '+' and '-' symbols. Bold dark ink outlines, smooth cel-shading, pure white background (#ffffff) with soft oval grey drop shadow. No hands, no brand text, no watermark."
    },
    {
        "filename": "ladowarka_baterii.jpg",
        "prompt": "A compact smart 4-bay AA/AAA battery charger angled in 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: matte-white and dark slate-grey dock holding 2 emerald-teal AA batteries and 1 sky-blue AAA battery, with the fourth empty slot showing a silver spring contact coil, 4 LED indicator lights (3 glowing green, 1 unlit grey), embossed lightning icon on front, and short USB-C cable peeking from the side. Bold dark ink outlines, smooth cel-shading, pure white background (#ffffff) with soft oval grey drop shadow. No brand text, no watermark."
    },

    # Grupa D: Ubrania i Akcesoria dla Ani
    {
        "filename": "spodnie_dlugie.jpg",
        "prompt": "A pair of comfortable classic blue denim jeans for a girl neatly laid out flat, in a charming 2D cartoon cel-shaded animation series style. Features: elastic comfort waistband, copper rivet details, front pockets, yellow contrast stitching, and neatly cuffed hems at the ankles. Clean bold dark ink outlines, smooth cel-shading with soft denim highlights, Bluey cartoon aesthetic. Centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No human wearing them, flat lay, no text, no watermark."
    },
    {
        "filename": "spodnie_krotkie.jpg",
        "prompt": "A pair of cheerful summer cotton sweat shorts for a girl laid out flat, in a charming 2D cartoon cel-shaded animation series style. Color: sunny pastel coral-salmon or peach with white drawstrings at the elastic waist and rounded retro white piping along the hems. Clean bold dark ink outlines, smooth flat cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. Empty garment flat lay, no text, no watermark."
    },
    {
        "filename": "cieple_spodnie.jpg",
        "prompt": "A pair of warm insulated winter ski snow pants (salopettes) for a girl laid out flat, in a charming 2D cartoon cel-shaded animation series style. Features: adjustable elastic shoulder suspender straps, reinforced darker knee patches, zippered side pockets, and elastic snow gaiters at the ankles. Color: deep berry plum with pastel lilac accents. Clean bold dark ink outlines, smooth cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. Empty garment, no text, no watermark."
    },
    {
        "filename": "gruba_czapka_zima.jpg",
        "prompt": "A cozy chunky cable-knit winter beanie hat for a girl in a charming 2D cartoon cel-shaded animation series style. Features: thick ribbed folded brim and a large, fluffy, soft yarn pom-pom on top. Color: soft lavender lilac with cream yarn accents. Clean bold dark ink outlines, smooth cel-shading, soft woven texture. Centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No mannequin, no head, no text, no watermark."
    },
    {
        "filename": "pizama_ania.jpg",
        "prompt": "A cozy two-piece children's pajama sleep set laid out flat, in a charming 2D cartoon cel-shaded animation series style. Includes: a soft short-sleeve cotton crewneck shirt and matching pajama shorts. Color: pastel sky-blue fabric adorned with a subtle, delicate pattern of smiling sleeping stars and tiny crescent moons. Clean bold dark ink outlines, smooth cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. Empty garments flat lay, no text, no watermark."
    },
    {
        "filename": "blok_rysunkowy.jpg",
        "prompt": "A spiral-bound artists' sketchbook and coloring pad lying flat at a slight angle, in a charming 2D cartoon cel-shaded animation series style. Features: a silver wire spiral binding along the top edge, cover is gently curled back revealing a crisp white page with a cute hand-drawn miniature colorful rainbow and small red heart sketched in the corner. Clean bold dark ink outlines, smooth cel-shading, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No text, no watermark."
    },
    {
        "filename": "kredki.jpg",
        "prompt": "A cheerful pencil case with a colorful fan of freshly sharpened wooden colored pencils, in a charming 2D cartoon cel-shaded animation series style. Features: a fabric zippered pencil pouch in teal and yellow, with sharp colored pencils peeking out in a neat spread (red, yellow, blue, green, orange, purple). Clean bold dark ink outlines, smooth cel-shading with soft highlights, centered on pure solid flat white background (#ffffff) with soft drop shadow underneath. No text, no watermark."
    },
    {
        "filename": "piornik.jpg",
        "prompt": "A charming children's zippered pencil case (piórnik szkolny) lying closed at a pleasant 3/4 angle, in a 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: High-quality durable fabric pencil pouch in cheerful pastel teal-mint and sunny yellow colors, with a smooth lilac zipper and a cute rubber zipper pull shaped like a smiling cloud. Pouch is neatly zipped shut, showing its stylish rounded rectangular barrel shape, clean contrast stitching, and a small front mesh pocket. Bold dark ink outlines, clean flat cel-shading with soft highlights, centered composition isolated on a pure flat solid white background (#ffffff) with soft subtle drop shadow underneath. No pencils sticking out, no text, no watermark."
    },
    {
        "filename": "kapsulki_zmywarka.jpg",
        "prompt": "A single packing item: dishwasher detergent pods in a small travel pack (kapsułki do zmywarki), shown in clear 3/4 front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: a neat little clear snap-lid travel organizer box holding 4 colorful multi-chamber dishwasher gel pods, each pod made of glossy translucent white, fresh sky-blue, and bright lime-green compartments side by side, plus one pod resting neatly right next to the transparent container to clearly show its cute three-chamber shape. Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no brand logos, no labels, no watermark."
    },
    {
        "filename": "gumki_wlosow.jpg",
        "prompt": "A single packing item: a neat little bundle of children's hair ties and soft fabric scrunchies (gumki do włosów dla dziewczynki), laid out flat in full top-front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: two fluffy gathered fabric scrunchies (one soft pastel mint-teal, one cheerful sky-blue with tiny white polka dots) and three smooth braided elastic hair bands (pastel lavender-lilac, sunny butter-yellow, and soft periwinkle blue) neatly arranged together so each hair tie is clearly visible (NO pink). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no labels, no watermark."
    },
    {
        "filename": "spinki_wlosow.jpg",
        "prompt": "A single packing item: a cute set of 4 children's snap hair clips (spinki do włosów dla dziewczynki), laid out neatly side by side in full flat front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: four glossy enamel-coated snap barrettes in playful kid-friendly shapes — a cheerful pastel yellow star clip, a fluffy sky-blue cloud clip, a soft mint-teal heart clip, and a classic pastel lavender-lilac teardrop snap clip with tiny star accents (NO pink). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no labels, no watermark."
    },
    {
        "filename": "okulary_marek.jpg",
        "prompt": "A single packing item: men's classic sunglasses (męskie okulary przeciwsłoneczne), shown fully unfolded with arms slightly angled in a clean front 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: timeless rectangular wayfarer-style matte charcoal-graphite and deep navy frame with subtle silver hinge pins, and dark smoke-tinted lenses showing crisp diagonal cartoon reflections. Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human head or hands, no text, no labels, no watermark."
    },
    {
        "filename": "okulary_ania.jpg",
        "prompt": "A single packing item: cute children's sunglasses (dziecięce okulary przeciwsłoneczne), shown fully unfolded in a clean front 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: rounded kid-sized durable matte frame in cheerful sky-blue and mint-teal with sunny yellow temple tips and tiny star accents on the corners, fitted with dark UV-protective tinted lenses with clean cartoon shine (NO pink). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human head or hands, no text, no labels, no watermark."
    },
    {
        "filename": "perfumy_marek.jpg",
        "prompt": "A single packing item: a men's cologne / perfume glass bottle (męskie perfumy), standing upright in a clean front 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: sturdy rectangular heavy-base glass flacon tinted cool steel-blue and slate grey, filled with pale aqua-blue liquid, topped with a sleek brushed-gunmetal and dark navy cylindrical atomizer cap, plus a minimal blank metallic badge plate on the front (no text). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no letters, no watermark."
    },
    {
        "filename": "perfumy_aga.jpg",
        "prompt": "A single packing item: an elegant women's perfume bottle (damskie perfumy), standing upright in a clean front 3/4 view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: faceted jewel-like rounded crystal glass flacon filled with warm golden-peach amber perfume, a delicate pastel rose-gold collar around the sprayer neck, and a charming round translucent cap with soft cartoon glass reflections. Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no letters, no watermark."
    },
    {
        "filename": "przekaski.jpg",
        "prompt": "A single packing item group: a cheerful assortment of children's travel snacks (przekąski na wycieczkę), laid out neatly together in clean top-front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: a colorful fruit puree squeeze pouch in sky-blue and yellow with a green cap, a crisp red apple, a wrapped wholesome oat granola bar in teal foil, and a small clear snack bag of golden star-shaped crackers, neatly grouped into one compact snack set. Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no brand logos, no watermark."
    },
    {
        "filename": "rekawiczki_ania.jpg",
        "prompt": "A single packing item: a matching pair of warm children's knitted winter five-finger gloves (zimowe rękawiczki dziecięce), laid out completely flat side by side with fingers spread open in full front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: soft cozy wool-knit kids gloves in cheerful sky-blue with mint-teal ribbed cuffs, subtle sunny yellow and cream stripes across the back of the hand, and gentle knit texture lines (NO pink, distinctly everyday knit gloves rather than ski mittens). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no labels, no watermark."
    },
    {
        "filename": "maskotka.jpg",
        "prompt": "A single packing item: a sweet beloved children's plush stuffed bunny toy (ulubiona maskotka dziecięca), sitting upright facing forward in full view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: a super-cuddly cream-white plush bunny with floppy ears (soft pale sky-blue inner ears), cute stitched nose and smiling eyes, wearing a cozy pastel mint-teal knit sweater with a tiny sunny yellow star patch (NO pink). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no labels, no watermark."
    },
    {
        "filename": "zabawki.jpg",
        "prompt": "A single packing item group: a compact set of children's travel toys (zabawki w podróż), neatly arranged together in clean 3/4 front view, in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls). Features: a cheerful mini coloring pad with a sky-blue cover and 3 colorful crayons (yellow, teal, purple), two chunky wooden building blocks, a cute miniature toy dinosaur in pastel green, and a classic colorful Rubik-style puzzle cube (NO pink). Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights, centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath. Square 1:1 composition, no human hands or person, no text, no labels, no watermark."
    }
]

NO_FOLD_RULE = " Always show the item completely unfolded and laid out flat in full view (never folded, stacked, or rolled up)."


def main():
    client = genai.Client(api_key=API_KEY)
    
    # Obsługa argumentów z linii poleceń (np. python scripts/generate_batch.py koc_czarny.jpg kapcie.jpg --force)
    requested = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv

    prompts_to_run = PROMPTS
    if requested:
        prompts_to_run = [p for p in PROMPTS if p["filename"] in requested]
        if not prompts_to_run:
            print(f"Brak zdefiniowanych promptów dla: {requested}")
            sys.exit(1)

    print(f"🚀 Rozpoczynam generowanie {len(prompts_to_run)} grafik do: {OUTPUT_DIR}")

    success_count = 0
    for idx, item in enumerate(prompts_to_run, 1):
        filename = item["filename"]
        target_path = OUTPUT_DIR / filename
        
        if target_path.exists() and not force:
            print(f"[{idx}/{len(prompts_to_run)}] ⏩ Plik {filename} już istnieje, pomijam (użyj --force aby nadpisać).")
            success_count += 1
            continue

        print(f"[{idx}/{len(prompts_to_run)}] 🎨 Generuję: {filename}...")
        try:
            # Użycie oficjalnego modelu Imagen 3 z Google GenAI SDK
            result = client.models.generate_images(
                model="imagen-3.0-generate-002",
                prompt=item["prompt"] + NO_FOLD_RULE,
                config=types.GenerateImagesConfig(
                    number_of_images=1,
                    aspect_ratio="1:1",
                    output_mime_type="image/jpeg"
                )
            )

            if result.generated_images:
                img_bytes = result.generated_images[0].image.image_bytes
                with open(target_path, "wb") as f:
                    f.write(img_bytes)
                print(f"    ✅ Zapisano: {target_path} ({len(img_bytes)} bajtów)")
                success_count += 1
            else:
                print(f"    ⚠️ Brak obrazu w odpowiedzi dla {filename}")
        except Exception as e:
            print(f"    ❌ Błąd dla {filename}: {e}")

    print(f"\n🎉 Zakończono! Pomyślnie gotowych: {success_count}/{len(PROMPTS)} grafik.")

if __name__ == "__main__":
    main()
