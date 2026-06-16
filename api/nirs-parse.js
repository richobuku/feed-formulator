import { parseNirsReport } from "./_lib/nirsParser.js";

export const config = { api: { bodyParser: { sizeLimit: "5mb" } } };

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { pdf } = req.body || {};
  if (!pdf) {
    res.status(400).json({ error: "pdf (base64 string) is required" });
    return;
  }

  try {
    const buffer = Buffer.from(pdf, "base64");
    const result = await parseNirsReport(buffer);
    res.status(200).json(result);
  } catch (err) {
    console.error("NIRS parse error:", err);
    res.status(400).json({ error: `Failed to parse PDF: ${err.message}` });
  }
}
