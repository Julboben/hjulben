// @ts-check

/**
 * A section's heading in a menu screen's list.
 * @param {string} title
 * @param {string} description
 */
export function menuSection(title, description) {
  const heading = document.createElement('h4');
  heading.className = 'menu-section';
  const strong = document.createElement('strong');
  strong.textContent = title;
  const small = document.createElement('small');
  small.textContent = description;
  heading.append(strong, small);
  return heading;
}
