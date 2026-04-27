const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');

if (!process.env.ANTHROPIC_API_KEY) {
  throw new Error('Saknad env-variabel: ANTHROPIC_API_KEY');
}

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * POST /api/kvitto/analysera
 *
 * Body: { base64Data: string, mediaType: string }
 * mediaType: 'image/jpeg' | 'image/png' | 'application/pdf'
 *
 * Returnerar: { datum, leverantor, belopp_inkl_moms, moms_belopp, valuta, beskrivning, kategori, ej_kvitto }
 */
router.post('/analysera', async (req, res) => {
  const { base64Data, mediaType } = req.body;

  if (!base64Data || !mediaType) {
    return res.status(400).json({ error: 'base64Data och mediaType krävs.' });
  }

  const isPdf = mediaType === 'application/pdf';

  const contentBlock = isPdf
    ? {
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data: base64Data },
      }
    : {
        type: 'image',
        source: { type: 'base64', media_type: mediaType, data: base64Data },
      };

  const prompt = `Du är en expert på svensk företagsbokföring. Analysera dokumentet och returnera ENBART ett JSON-objekt utan förklaringar eller markdown.

Om dokumentet INTE är ett kvitto, faktura eller kontoutdrag — returnera:
{"ej_kvitto":true,"datum":"","leverantör":"","belopp_inkl_moms":0,"moms_belopp":0,"valuta":"SEK","beskrivning":"","kategori":""}

Annars, returnera:
{"ej_kvitto":false,"datum":"YYYY-MM-DD","leverantör":"","belopp_inkl_moms":0.00,"moms_belopp":0.00,"valuta":"SEK","beskrivning":"","kategori":""}

REGLER FÖR VARJE FÄLT:

datum: Köpdatum (YYYY-MM-DD). Om okänt, använd "".

leverantör: Företagsnamn/butikens namn, max 40 tecken.

belopp_inkl_moms: DET TOTALA SLUTBELOPPET inklusive all moms. Leta efter "Totalt", "Total", "Att betala", "To pay", "Summa att betala". Aldrig delsumma eller belopp exkl. moms.

moms_belopp: Summan av alla momsrader. Svenska momssatser:
- 25% (standard): elektronik, kläder, tjänster — netto × 0.25
- 12% (mat/hotell): livsmedel, restaurang, hotell — netto × 0.12
- 6% (böcker/trafik): böcker, kollektivtrafik, tidningar — netto × 0.06
- 0%: porto, läkarvård, finansiella tjänster
Syns momsen explicit — använd det exakta beloppet. Annars beräkna utifrån varutyp.

valuta: ISO-valutakod (SEK, EUR, USD, GBP, NOK, DKK osv.).

beskrivning: Vad köpet avser, max 60 tecken. T.ex. "Kaffe och lunch, 2 pers", "Netlify Pro april", "Taxiresa Arlanda–city". Ej leverantörens namn.

kategori: Välj EXAKT ETT:
- "Förbrukningsinventarier" — utrustning, verktyg, elektronik under 25 000 kr
- "Förbrukningsmaterial" — material/varor som förbrukas i verksamheten
- "Hotell och boende" — hotell, AirBnB, stuga vid tjänsteresa
- "IT-tjänster" — molntjänster, hosting, API, server, domän
- "Kontorsmaterial" — papper, pennor, mappar, skrivartillbehör
- "Parkering" — parkeringsavgifter
- "Programvaror" — mjukvarulicenser, SaaS-abonnemang
- "Resekostnad" — tåg, flyg, taxi, buss, hyrbil i tjänsten
- "Sjukvård / Friskvård" — gym, massage, läkare, apotek
- "Telefoni" — mobilabonnemang, telefonsamtal, SMS-tjänster
- "Extern representation" — restaurang/mat för kunder eller affärskontakter
- "Intern representation" — personalfika, konferens, intern samling med mat

Svara ENBART med JSON-objektet. Inga förklaringar, ingen markdown.`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      betas: isPdf ? ['pdfs-2024-09-25'] : undefined,
      messages: [
        {
          role: 'user',
          content: [contentBlock, { type: 'text', text: prompt }],
        },
      ],
    });

    const text = message.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('[kvitto] Kunde inte tolka svar:', text);
      return res.status(500).json({ error: 'Kunde inte tolka AI-svar.' });
    }

    const parsed = JSON.parse(jsonMatch[0]);
    return res.json(parsed);
  } catch (err) {
    console.error('[kvitto] Anthropic-fel:', err.message);
    return res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
