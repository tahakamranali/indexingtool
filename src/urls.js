function parseUrls(contents) {
  const lines = contents.split(/\r?\n/);
  const urls = [];
  const seen = new Set();

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    let url;
    try {
      url = new URL(line);
    } catch {
      throw new Error(`Invalid URL on line ${index + 1}: ${line}`);
    }

    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) {
      throw new Error(`Only absolute HTTP(S) URLs are allowed (line ${index + 1}).`);
    }

    const normalized = url.toString();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      urls.push(normalized);
    }
  }

  return urls;
}

module.exports = { parseUrls };
