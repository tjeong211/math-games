// Small page helpers shared by the Math Maze teacher screens.
export const $ = (id) => document.getElementById(id);

// Text children only become text nodes, so names are never read as HTML.
export function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== false));
  return node;
}

export function msg(text) {
  $('msg').textContent = text;
  $('msg').hidden = !text;
}

// The free (Spark) plan's daily limit is used up (20,000 writes, 20,000 deletes, 50,000 reads a day):
// every write fails until midnight Pacific time, so trying again does not help.
export const isQuota = (e) => e?.code === 'resource-exhausted';
export const QUOTA_MSG = 'Today’s free Firebase limit is used up. Try again tomorrow, or see README.';

export const report = (e) => {
  console.warn(e);
  msg(isQuota(e) ? QUOTA_MSG : `Something went wrong: ${e.code || e.message}. Check the internet connection.`);
};

// Tap twice, so a stray tap does not delete anything. A second tap within half a second is a double
// tap and does not count. Returns a function that disarms it.
export function twoTap(button, again, action) {
  let armed = null, label = '', since = 0;
  const disarm = () => {
    if (!armed) return;
    clearTimeout(armed);
    armed = null;
    button.textContent = label;
    button.classList.remove('armed');
  };
  button.onclick = () => {
    if (armed) {
      if (performance.now() - since < 500) return;
      disarm();
      return Promise.resolve(action()).catch(report);
    }
    since = performance.now();
    label = button.textContent;
    button.textContent = again;
    button.classList.add('armed');
    armed = setTimeout(disarm, 4000);
  };
  return disarm;
}
