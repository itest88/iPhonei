// Minimal M3U / M3U8 playlist parser.
// Returns: [{ name, url, group, logo }]
function parseM3U(text) {
  const lines = text.split(/\r?\n/);
  const channels = [];
  let pending = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      const attrs = {};
      const attrRe = /([a-zA-Z0-9-]+)="([^"]*)"/g;
      let m;
      while ((m = attrRe.exec(line)) !== null) attrs[m[1]] = m[2];
      const comma = line.indexOf(',');
      const name = comma >= 0 ? line.slice(comma + 1).trim() : 'Unnamed';
      pending = {
        name: name || attrs['tvg-name'] || 'Unnamed',
        group: attrs['group-title'] || '',
        logo: attrs['tvg-logo'] || ''
      };
    } else if (!line.startsWith('#')) {
      const url = line;
      if (/^https?:\/\//i.test(url)) {
        channels.push({
          name: pending ? pending.name : url,
          group: pending ? pending.group : '',
          logo: pending ? pending.logo : '',
          url: url
        });
      }
      pending = null;
    }
  }
  return channels;
}
