// The visitor's time zone, for every page: the one of their device, or the one they picked themselves. Load it before anything that shows a time.
// Fills #clk, where a page has it, with the live time and a list to pick another zone.
(function () {
  const KEY = 'gm_zone', ok = (z) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return !!z; } catch (e) { return false; } }; // the old key gm_tz was also written without a choice, so it is not read
  const read = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } }, mine = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', saved = read(), tz = ok(saved) ? saved : ok(mine) ? mine : 'UTC';
  const city = (z) => z.split('/').pop().replace(/_/g, ' '), name = (z) => { try { const n = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'longGeneric' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName').value; return /^GMT/.test(n) ? city(z) + ' time' : n; } catch (e) { return city(z) + ' time'; } };
  const save = (z) => { try { if (!z || z === mine) localStorage.removeItem(KEY); else localStorage.setItem(KEY, z); } catch (e) {} };
  window.GM_TZ = tz; window.GoldZone = { tz, mine, name, save };
  const box = document.getElementById('clk'); if (!box) return;
  const COMMON = [['New York', 'America/New_York'], ['Chicago', 'America/Chicago'], ['Denver', 'America/Denver'], ['Los Angeles', 'America/Los_Angeles'], ['London', 'Europe/London'], ['Dubai', 'Asia/Dubai'], ['India', 'Asia/Kolkata'], ['Singapore', 'Asia/Singapore'], ['Shanghai', 'Asia/Shanghai'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney']];
  const opt = (z, t) => `<option value="${z}">${t}</option>`, all = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [];
  box.innerHTML = `<time></time><span>${name(tz)}</span><select aria-label="Time zone">${opt('', `My device (${name(mine)})`)}<optgroup label="Common">${COMMON.map(([n, z]) => opt(z, n)).join('')}</optgroup><optgroup label="All">${all.map((z) => opt(z, z.replace(/_/g, ' '))).join('')}</optgroup></select>`;
  const s = box.lastElementChild; s.value = tz === mine ? '' : tz; s.onchange = () => { save(s.value); location.reload(); };
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit' }), tick = () => { box.firstElementChild.textContent = f.format(new Date()); setTimeout(tick, 1000 - (Date.now() % 1000)); }; tick();
})();
