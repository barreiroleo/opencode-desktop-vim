// Prepended to every bundle that runs in Psychoscript (the Rune plugin and the suite runner), after the vim.js
// patches. Psychoscript has no browser globals, and vim.js reads three of them. They are declared as `var`
// at the top of the bundle, so they shadow nothing in a browser and give the runtime what vim.js touches.
//
// - window: vim.js:961-984 times the insert-mode key chord with window.setTimeout and clearTimeout.
//   The timer never fires here because the core resolves chords itself.
// - navigator.clipboard: vim.js:1516 (writeText) and vim.js:3254 (readText) for the "+" register.
//   The plugin handles the system clipboard through its own port, so these only keep vim.js from throwing.
// - document: vim.js:5281 dom() builds the message and prompt nodes used by showPrompt, processSearch and
//   macro recording (vim.js:687). The stub keeps a tree of plain objects with the few members vim.js uses.
var window = { setTimeout: function () { return 0 }, clearTimeout: function () {} };
var navigator = { clipboard: { writeText: function () { return Promise.resolve() }, readText: function () { return Promise.resolve("") } } };
var document = (function () {
  function textNode(text) { return { nodeType: 3, textContent: String(text) } }
  function find(node, tag) {
    for (var i = 0; i < node.children.length; i++) {
      var child = node.children[i]
      if (child.tagName === tag) return child
      if (child.children) { var deep = find(child, tag); if (deep) return deep }
    }
    return null
  }
  function element(tag) {
    return {
      nodeType: 1, tagName: tag, children: [], style: {}, textContent: "",
      appendChild: function (child) { this.children.push(child); this.textContent += child.textContent || ""; return child },
      setAttribute: function () {},
      querySelector: function (selector) { return find(this, selector) },
    }
  }
  return { createElement: element, createTextNode: textNode }
})();
