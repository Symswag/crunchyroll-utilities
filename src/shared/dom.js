// =====================================================================
// Petit utilitaire de création d'éléments DOM, sans innerHTML pour les
// données dynamiques (évite toute injection HTML).
// =====================================================================
'use strict';

/**
 * el('button', { class: 'x', text: 'OK', onClick: fn }, child1, child2)
 *
 * Propriétés spéciales :
 *   class     -> className
 *   text      -> textContent
 *   svg       -> innerHTML (réservé aux icônes constantes de l'extension)
 *   dataset   -> data-* (objet)
 *   onXxx     -> addEventListener('xxx', fn)
 * Les autres clés sont affectées comme propriétés DOM si elles existent,
 * sinon comme attributs.
 */
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (name === 'class') node.className = value;
        else if (name === 'text') node.textContent = value;
        else if (name === 'svg') node.innerHTML = value;
        else if (name === 'dataset') Object.assign(node.dataset, value);
        else if (/^on[A-Z]/.test(name)) node.addEventListener(name.slice(2).toLowerCase(), value);
        else if (name in node) node[name] = value;
        else node.setAttribute(name, value === true ? '' : String(value));
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        node.append(child);
    }
    return node;
}
