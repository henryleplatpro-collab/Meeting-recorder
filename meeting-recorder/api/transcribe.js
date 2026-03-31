import formidable from 'formidable';
import fs from 'fs';
import fetch from 'node-fetch';
import FormData from 'form-data';

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const form = formidable({ maxFileSize: 25 * 1024 * 1024 });

  form.parse(req, async (err, fields, files) => {
    if (err) return res.status(400).json({ error: 'Erreur parsing audio: ' + err.message });

    const file = files.file?.[0] || files.file;
    if (!file) return res.status(400).json({ error: 'Fichier audio manquant' });

    try {
      const fd = new FormData();
      fd.append('file', fs.createReadStream(file.filepath), {
        filename: file.originalFilename || 'audio.webm',
        contentType: file.mimetype || 'audio/webm',
      });
      fd.append('model', 'whisper-1');
      fd.append('language', 'fr');
      fd.append('response_format', 'json');

      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
          ...fd.getHeaders(),
        },
        body: fd,
      });

      const data = await response.json();

      if (!response.ok) {
        return res.status(500).json({ error: data.error?.message || 'Erreur Whisper' });
      }

      res.status(200).json({ text: data.text });
    } catch (e) {
      res.status(500).json({ error: e.message });
    } finally {
      try { fs.unlinkSync(file.filepath); } catch {}
    }
  });
}
