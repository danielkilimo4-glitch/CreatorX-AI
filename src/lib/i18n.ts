/** Kiswahili for the app's own words. Anything not listed stays in English. */
import { loadSettings } from './settings'

const PAIRS = `Dashboard|Dashibodi
Templates|Violezo
Brand Kit|Utambulisho wa Biashara
AI Agent|Msaidizi wa AI
Video Studio|Studio ya Video
Image Studio|Studio ya Picha
Voice Studio|Studio ya Sauti
Writing Studio|Studio ya Uandishi
Social Media|Mitandao ya Kijamii
Marketing|Masoko
Documents|Nyaraka
Projects|Miradi
Project|Mradi
Library|Maktaba
Automations|Kazi za Kiotomatiki
Account|Akaunti
Settings|Mipangilio
Privacy|Faragha
More|Zaidi
All areas|Sehemu zote
Soon|Karibuni
Close|Funga
Open|Fungua
New|Mpya
Back|Rudi
Delete|Futa
Cancel|Ghairi
Copy|Nakili
Send|Tuma
Approve|Idhinisha
Try again|Jaribu tena
Download|Pakua
Save to project|Hifadhi kwenye mradi
Loading…|Inapakia…
Reload|Pakia upya
Install app|Sakinisha programu
Open app|Fungua programu
Create|Unda
Next|Endelea
Done|Maliza
Reset|Anza upya
Remove|Ondoa
Rename|Badilisha jina
Restore|Rejesha
Back up|Hifadhi nakala
Backup|Nakala rudufu
Choose a project…|Chagua mradi…
Choose a project or tap New to start. Your work is saved inside it.|Chagua mradi au gusa Mpya kuanza. Kazi yako inahifadhiwa ndani yake.
Trim, merge, style, caption and export.|Kata, unganisha, pamba, weka maandishi na utoe video.
Posters, photo enhancement and AI pictures.|Mabango, kuboresha picha na picha za AI.
AI voiceovers, recording and editing.|Sauti za AI, kurekodi na kuhariri.
Outlines, editing and PDF export.|Mpangilio, kuhariri na kutoa PDF.
A content calendar for your platforms.|Kalenda ya machapisho ya mitandao yako.
Plan campaigns and fill your calendar.|Panga kampeni na ujaze kalenda yako.
Invoices, quotations, tasks and notes.|Ankara, makadirio, kazi na kumbukumbu.
Ready-made posters, videos and captions.|Mabango, video na maandishi yaliyo tayari.
Your logo and colours, saved once.|Nembo na rangi zako, zihifadhi mara moja.
Chat with Daniel. He drafts, you approve.|Ongea na Daniel. Anaandaa, wewe unaidhinisha.
Create More.|Unda Zaidi.
Do More.|Fanya Zaidi.
Create More. Do More.|Unda Zaidi. Fanya Zaidi.
Edit video, images and audio, write content and run your marketing paperwork from your phone. Built in Kenya, open to the world.|Hariri video, picha na sauti, andika maudhui na uendeshe masoko ya biashara yako kwa simu. Imetengenezwa Kenya kwa ajili ya dunia.
Start from a template|Anza na kiolezo
Edit a video|Hariri video
See all tools|Ona zana zote
Works on your phone|Inafanya kazi kwenye simu
No watermark|Hakuna alama ya maji
Videos stay on your device|Video zinabaki kwenye simu yako
Free to use|Bure kutumia
From idea to post in three steps|Kutoka wazo hadi chapisho kwa hatua tatu
Set your brand|Weka utambulisho wako
Logo, colours and phone number, saved once.|Nembo, rangi na namba ya simu, mara moja tu.
Pick a template|Chagua kiolezo
Posters, videos and captions ready for your details.|Mabango, video na maandishi yanayosubiri maelezo yako.
Export and share|Toa na usambaze
Download it and post on TikTok, Instagram or WhatsApp.|Pakua na uchapishe TikTok, Instagram au WhatsApp.
What you can do today|Unachoweza kufanya leo
Your files stay with you|Faili zako zinabaki kwako
Privacy and terms|Faragha na masharti
Email|Barua pepe
Getting started|Kuanza
1. Set up your brand|1. Weka utambulisho wako
2. Start from a template|2. Anza na kiolezo
3. Ask Daniel|3. Muulize Daniel
Add your logo, colours and phone number once.|Weka nembo, rangi na namba ya simu mara moja.
Pick a poster, video or caption and change the words.|Chagua bango, video au maandishi kisha badilisha maneno.
Tap the Daniel button and say what you need. You approve before anything is saved.|Gusa kitufe cha Daniel useme unachohitaji. Unaidhinisha kabla ya chochote kuhifadhiwa.
Open Brand Kit|Fungua Utambulisho
Browse templates|Tazama violezo
Chat with him|Ongea naye
Chat with Daniel|Ongea na Daniel
Ask Daniel…|Muulize Daniel…
Daniel is thinking…|Daniel anafikiria…
Habari! I’m Daniel. Tell me what you want to make or get done.|Habari! Mimi ni Daniel. Niambie unataka kutengeneza au kufanya nini.
Recent projects|Miradi ya karibuni
New project|Mradi mpya
Saved work|Kazi zilizohifadhiwa
Open Library|Fungua Maktaba
No projects yet. Pick a studio above to start.|Bado huna mradi. Chagua studio hapo juu uanze.
Posters|Mabango
Videos|Video
Words|Maandishi
Pick one, then add your own photo, video and details.|Chagua kimoja, kisha weka picha, video na maelezo yako.
Set up your brand first (optional)|Weka utambulisho wako kwanza (si lazima)
Save your logo and colours once. Templates and invoices use them.|Hifadhi nembo na rangi zako mara moja. Violezo na ankara vitazitumia.
Business name|Jina la biashara
Tagline|Kaulimbiu
Phone or M-Pesa till to show|Namba ya simu au till ya M-Pesa
Brand colour|Rangi ya biashara
Text colour|Rangi ya maandishi
Upload logo|Pakia nembo
Change logo|Badilisha nembo
Remove logo|Ondoa nembo
Save brand|Hifadhi utambulisho
Use it in a template|Itumie kwenye kiolezo
Edit a video|Hariri video
New video edit|Video mpya
Or open a project|Au fungua mradi
Export MP4|Toa MP4
Export ZIP|Toa ZIP
Undo|Tendua
Redo|Rudia
▶ Play|▶ Cheza
■ Stop|■ Simamisha
Edit|Hariri
Captions|Manukuu
Text|Maandishi
Audio|Sauti
Format|Umbo
Clips|Vipande
Clip|Kipande
Upload videos or photos|Pakia video au picha
Split here|Gawanya hapa
Extract audio|Toa sauti
Cut silences|Kata ukimya
Detect scenes|Tambua matukio
Duplicate clip|Nakili kipande
Use playhead|Tumia hapa
This clip’s speed|Kasi ya kipande hiki
This clip’s volume|Sauti ya kipande hiki
Same as video|Kama video nzima
Mute|Zima sauti
Transition into this clip|Mpito kuingia kipande hiki
None|Hakuna
Fade through black|Fifia kwa nyeusi
Fade through white|Fifia kwa nyeupe
Slide in|Ingiza kwa kuteleza
✨ One-tap AI edit|✨ Hariri kwa AI kwa mguso mmoja
What should it feel like? (optional)|Iwe na hisia gani? (si lazima)
Spoken language|Lugha inayozungumzwa
Send the sound and my notes to the AI server|Tuma sauti na maelezo yangu kwa seva ya AI
Edit it for me|Nihariria
Copy caption|Nakili maelezo
Post caption|Maelezo ya chapisho
AI short clip|Kipande kifupi cha AI
Length|Urefu
Make short clip|Tengeneza kipande kifupi
Tell the AI what to change|Iambie AI unachotaka kubadilisha
Do it|Fanya
Make subtitles|Tengeneza manukuu
Add subtitle|Ongeza nukuu
Subtitle size|Ukubwa wa manukuu
Style of words|Mtindo wa maneno
Full lines|Mistari kamili
Pop-up words (TikTok)|Maneno yanayojitokeza (TikTok)
Small|Ndogo
Medium|Wastani
Large|Kubwa
Text, stickers and logo|Maandishi, vibandiko na nembo
Add timed text|Ongeza maandishi
Text style|Mtindo wa maandishi
Title text (whole video)|Kichwa (video nzima)
Title position|Mahali pa kichwa
Top|Juu
Middle|Katikati
Bottom|Chini
Voiceover|Sauti ya maelezo
Record my voice|Rekodi sauti yangu
Stop recording|Acha kurekodi
AI voice|Sauti ya AI
Make AI voice|Tengeneza sauti ya AI
Sound|Sauti
Background audio|Muziki wa nyuma
Upload audio|Pakia sauti
Aspect ratio|Uwiano wa picha
Quality|Ubora
Speed|Kasi
Look|Mwonekano
Mirror the picture|Geuza picha kama kioo
Headline|Kichwa
Smaller text|Maandishi madogo
Bottom line|Mstari wa chini
Show my brand logo|Onyesha nembo yangu
Set up your brand logo|Weka nembo ya biashara
Generate with AI|Tengeneza kwa AI
Generate picture|Tengeneza picha
Enhance|Boresha
Auto enhance|Boresha kiotomatiki
Upload image|Pakia picha
Image|Picha
Size|Ukubwa
Fit|Mkao
Background|Mandharinyuma
Rotate|Zungusha
Brightness|Mwangaza
Contrast|Utofauti
Text size|Ukubwa wa maandishi
Create image|Unda picha
Campaign name|Jina la kampeni
Goal|Lengo
Ideal customer|Mteja lengwa
Offer|Ofa
Key message|Ujumbe mkuu
Channels|Njia za matangazo
Budget (KES)|Bajeti (KES)
Start|Mwanzo
End|Mwisho
AI language|Lugha ya AI
Plan it with AI|Panga kwa AI
Create plan PDF|Unda PDF ya mpango
Add to content calendar|Weka kwenye kalenda
Open content calendar|Fungua kalenda
Add post|Ongeza chapisho
Export CSV|Toa CSV
Write with AI|Andika kwa AI
Date|Tarehe
Platform|Mtandao
Invoices|Ankara
Tasks|Kazi
Meeting notes|Kumbukumbu za mkutano
Invoice|Ankara
Quotation|Makadirio ya bei
Number|Namba
Your business|Biashara yako
Client|Mteja
Item|Bidhaa
Quantity|Idadi
Price (KES)|Bei (KES)
Add item|Ongeza bidhaa
Total|Jumla
Create PDF|Unda PDF
Notes and payment details|Maelezo na namna ya kulipa
What are you writing?|Unaandika nini?
Topic|Mada
Audience|Walengwa
Tone|Sauti ya uandishi
Language|Lugha
Insert outline|Weka mpangilio
Your name|Jina lako
Business or brand|Biashara au chapa
Preferred content language|Lugha ya maudhui
App language|Lugha ya programu
Reduce animations|Punguza michoro inayosogea
Save settings|Hifadhi mipangilio
Delete all my data|Futa data yangu yote
Sign in|Ingia
Create account|Fungua akaunti
Sign in to my account|Ingia kwenye akaunti yangu
Password|Nenosiri
Sync now|Sawazisha sasa
Sign out|Toka
Delete account|Futa akaunti
Search files|Tafuta faili
Search projects|Tafuta miradi
All types|Aina zote
Client Links|Viungo vya Wateja
Go Pro|Jiunge na Pro
Send work to clients for approval.|Tuma kazi kwa wateja waidhinishe.
Send to client for approval|Tuma kwa mteja aidhinishe
Create link|Unda kiungo
Creating link…|Inaunda kiungo…
Copy link|Nakili kiungo
Send on WhatsApp|Tuma kwa WhatsApp
Link copied.|Kiungo kimenakiliwa.
See your client’s answer|Ona jibu la mteja
My links|Viungo vyangu
See Pro|Ona Pro
Posters and invoices you sent for approval.|Mabango na ankara ulizotuma ziidhinishwe.
Check for answers|Angalia majibu
Waiting for the client|Inasubiri mteja
Approved|Imeidhinishwa
Changes requested|Mabadiliko yameombwa
Expired|Muda umeisha
Comment|Maoni
Ask for changes|Omba mabadiliko
Download the PDF|Pakua PDF
Download the picture|Pakua picha
M-Pesa phone number|Namba ya simu ya M-Pesa
Pay KES 150 with M-Pesa|Lipa KES 150 kwa M-Pesa
KES 150 for 30 days.|KES 150 kwa siku 30.
Sales|Mauzo
Customer Replies|Majibu kwa Wateja
QR & Links|QR na Viungo
QR & WhatsApp Links|QR na Viungo vya WhatsApp
Paid, unpaid, reminders and receipts.|Zilizolipwa, zisizolipwa, vikumbusho na risiti.
Answer customers faster.|Jibu wateja haraka.
WhatsApp order links and QR codes.|Viungo vya oda vya WhatsApp na misimbo ya QR.
Who has paid you, and who still owes.|Nani amekulipa, na nani bado anadaiwa.
Still owed|Bado unadai
Paid this month|Zilizolipwa mwezi huu
All invoices|Ankara zote
Unpaid only|Ambazo hazijalipwa
Paid|Imelipwa
Unpaid|Haijalipwa
Mark as paid|Weka kuwa imelipwa
Mark as unpaid|Weka kuwa haijalipwa
Send reminder on WhatsApp|Tuma kikumbusho kwa WhatsApp
Download receipt|Pakua risiti
Export to Excel (CSV)|Toa kwa Excel (CSV)
Make an invoice|Tengeneza ankara
Customer’s message|Ujumbe wa mteja
Write replies|Andika majibu
Writing…|Inaandika…
WhatsApp order link|Kiungo cha oda cha WhatsApp
QR code|Msimbo wa QR
Download QR code|Pakua msimbo wa QR
Download every size (ZIP)|Pakua ukubwa wote (ZIP)`

const SW = new Map(PAIRS.split('\n').map(l => l.split('|') as [string, string]))
export const translate = (text: string) => {
  const key = text.trim()
  const found = key && SW.get(key)
  return found ? text.replace(key, found) : text
}

const ATTRS = ['placeholder', 'aria-label', 'title']
/** Text boxes hold the user's own words, so they are never touched. */
function walk(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement?.closest('textarea, script, style, [data-no-translate]')) return
    const next = translate(node.nodeValue ?? '')
    if (next !== node.nodeValue) node.nodeValue = next
    return
  }
  if (!(node instanceof Element) || node.closest('[data-no-translate]')) return
  // A choice without its own value uses its words as the value, so keep the English one.
  if (node instanceof HTMLOptionElement && !node.hasAttribute('value')) node.setAttribute('value', node.text)
  for (const a of ATTRS) {
    const v = node.getAttribute(a)
    if (v && translate(v) !== v) node.setAttribute(a, translate(v))
  }
  node.childNodes.forEach(walk)
}

export function startTranslation() {
  if (loadSettings().ui !== 'sw') return
  document.documentElement.lang = 'sw'
  new MutationObserver(changes => {
    for (const c of changes) {
      if (c.type === 'childList') c.addedNodes.forEach(walk)
      else walk(c.target)
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
  walk(document.body)
}
