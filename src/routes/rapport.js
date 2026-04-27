const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * POST /api/rapport/generera
 *
 * Body: { period, intakter, kostnader, resultat, momsSkyldighet, kontoSaldon }
 * Returnerar: { rapport: string }
 */
router.post('/generera', async (req, res) => {
  const { period, intakter, kostnader, resultat, momsSkyldighet, kontoSaldon } = req.body;

  if (!period) {
    return res.status(400).json({ error: 'period krävs.' });
  }

  const kontoSammanfattning = (kontoSaldon || [])
    .map((k) => `${k.konto} ${k.namn}: ${Number(k.saldo).toFixed(2)} SEK`)
    .join('\n');

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: `Du är en erfaren revisor och ekonomirådgivare för ett litet SaaS-bolag.
Analysera följande bokföringsdata för perioden ${period} och ge en kort, handlingsbar rapport på svenska.

RESULTATRÄKNING:
- Intäkter: ${Number(intakter).toFixed(2)} SEK
- Kostnader: ${Number(kostnader).toFixed(2)} SEK
- Resultat: ${Number(resultat).toFixed(2)} SEK
- Momsskyldighet: ${Number(momsSkyldighet).toFixed(2)} SEK

KONTOSALDON:
${kontoSammanfattning}

Ge:
1. En kort sammanfattning av månaden (2-3 meningar)
2. Tre konkreta observationer eller råd
3. Momskommentar
4. Eventuella varningssignaler

Håll dig under 400 ord. Använd enkel, tydlig svenska.`,
        },
      ],
    });

    return res.json({ rapport: message.content[0].text });
  } catch (err) {
    console.error('[rapport] Anthropic-fel:', err.message);
    return res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
