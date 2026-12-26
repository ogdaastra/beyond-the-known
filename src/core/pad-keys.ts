/**
 * What the buttons of a controller do on this page, for its foot: `['LB RB', 'Next part']`. The style
 * sheet shows it only to somebody who has one in their hands. A reader of the page has the names of
 * the controls already.
 */
export function padKeys(...keys: readonly (readonly [buttons: string, does: string])[]) {
  const line = document.createElement('p');
  line.className = 'pad-keys';
  line.setAttribute('aria-hidden', 'true');
  line.append(
    ...keys.map(([buttons, does]) => {
      const one = document.createElement('span');
      for (const name of buttons.split(' ')) {
        const key = document.createElement('kbd');
        key.textContent = name;
        one.append(key);
      }
      one.append(does);
      return one;
    }),
  );
  return line;
}
