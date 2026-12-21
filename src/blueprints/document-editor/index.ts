import type { BlueprintDefinition } from "@/types/blueprint";

export const blueprint: BlueprintDefinition = {
  slug: "document-editor",
  name: "Document editor",
  order: 3,
  summary:
    "A desktop-style editor with undo, shapes, formulas and export plugins: see which patterns sit where in a client app.",
  intro:
    "A desktop-style editor whose documents hold text boxes, shapes, groups of shapes and table cells with formulas. Input becomes commands kept in a history for undo. The document is a tree of elements that notifies the views when it changes. A renderer and the exporters walk that tree without the elements knowing about them, and export formats are plugins. Follow six actions through the zones and see which patterns usually sit where.",
  viewBox: "0 60 1040 560",
  participants: [
    {
      id: "user",
      label: "User",
      role: "Outside actor",
      description: "The person using the editor: drags shapes, types, enters formulas and exports.",
      x: 60,
      y: 300,
      width: 90,
    },
    {
      id: "ui",
      label: "UI shell",
      role: "View",
      description:
        "Menus, toolbars and the page view. Builds its widgets from one theme factory and subscribes to the document to stay up to date.",
      x: 240,
      y: 300,
      width: 130,
      patterns: ["abstract-factory"],
    },
    {
      id: "controller",
      label: "Input handler",
      role: "Controller",
      description:
        "Turns clicks, drags and key presses into command objects, runs them and records them for undo.",
      x: 430,
      y: 130,
      width: 140,
      patterns: ["command"],
    },
    {
      id: "history",
      label: "History",
      role: "Undo stack",
      description:
        "Keeps the executed commands and the saved snapshots so that Undo has something to pop.",
      x: 720,
      y: 130,
      width: 130,
      patterns: ["command", "memento"],
    },
    {
      id: "model",
      label: "Document model",
      role: "Model",
      description:
        "The document: a tree of text boxes, shapes, groups and table cells. It can copy elements, snapshot itself, evaluate cell formulas and tell the views when it changes.",
      x: 560,
      y: 300,
      width: 160,
      patterns: ["composite", "prototype", "interpreter", "observer"],
    },
    {
      id: "renderer",
      label: "Renderer",
      role: "Draws the page",
      description:
        "Walks the element tree and draws each element. Repeated styles are shared objects rather than one copy per element.",
      x: 430,
      y: 470,
      width: 140,
      patterns: ["visitor", "flyweight"],
    },
    {
      id: "exporters",
      label: "Export host",
      role: "Plugin host",
      description:
        "Loads export plugins and runs the one the user picks. It has no code for any particular format and walks the document with a visitor.",
      x: 760,
      y: 470,
      width: 140,
      patterns: ["plugin", "visitor"],
    },
    {
      id: "plugins",
      label: "Exporter plugins",
      role: "Outside actor",
      description: "Separate modules, one per file format (Markdown, HTML, ...), loaded by id.",
      x: 940,
      y: 380,
      width: 150,
    },
    {
      id: "file",
      label: "File system",
      role: "Outside actor",
      description: "Where exported files are written.",
      x: 940,
      y: 550,
      width: 110,
    },
  ],
  relations: [
    {
      id: "user-ui",
      from: "user",
      to: "ui",
      type: "calls",
      description: "The user drags, types or picks a menu item.",
    },
    {
      id: "ui-controller",
      from: "ui",
      to: "controller",
      type: "calls",
      description: "The view passes raw input on to the input handler.",
    },
    {
      id: "controller-history",
      from: "controller",
      to: "history",
      type: "calls",
      description: "The input handler records commands and snapshots, and pops them for undo.",
    },
    {
      id: "controller-model",
      from: "controller",
      to: "model",
      type: "calls",
      description: "The input handler changes the document: runs commands, undoes them, restores.",
    },
    {
      id: "model-ui",
      from: "model",
      to: "ui",
      type: "notifies",
      description: "The model notifies the views when the document changes.",
    },
    {
      id: "ui-renderer",
      from: "ui",
      to: "renderer",
      type: "calls",
      description: "The view asks the renderer to draw the page.",
    },
    {
      id: "renderer-model",
      from: "renderer",
      to: "model",
      type: "calls",
      description: "The renderer walks the element tree.",
    },
    {
      id: "ui-exporters",
      from: "ui",
      to: "exporters",
      type: "calls",
      description: "File > Export asks the export host for a format.",
      bend: 30,
    },
    {
      id: "exporters-plugins",
      from: "exporters",
      to: "plugins",
      type: "calls",
      description: "The host loads the plugin modules and calls the one for the chosen format.",
    },
    {
      id: "exporters-model",
      from: "exporters",
      to: "model",
      type: "calls",
      description: "The host walks the element tree to gather what an exporter formats.",
    },
    {
      id: "exporters-file",
      from: "exporters",
      to: "file",
      type: "calls",
      description: "The host writes the exported text to a file.",
    },
  ],
  flows: [
    {
      id: "startup",
      title: "Open the editor",
      summary:
        "At startup the export host loads its plugins, the UI shell builds its widgets from a theme factory, and the views subscribe to the document.",
      steps: [
        {
          title: "Export host loads its plugins",
          description:
            "The host reads a manifest of plugin modules and loads each one. Every plugin is registered under the id it reports itself, so the host can find it later without knowing any format.",
          highlight: ["exporters", "plugins", "exporters-plugins"],
          packets: [
            { relation: "exporters-plugins", label: "load module" },
            { relation: "exporters-plugins", label: "plugin id", reverse: true, after: 0 },
          ],
          ref: { kind: "pattern", slug: "plugin", region: "pluginLoader" },
          caption:
            "From the Plugin example (a host exporting a document as Markdown, HTML or JSON): in the editor the loaded plugins are the export formats.",
        },
        {
          title: "UI shell builds its widgets from a theme factory",
          description:
            "The shell asks one factory for every widget it needs, here the dark theme's. All widgets then match, and switching theme means passing a different factory, not editing the shell.",
          highlight: ["ui"],
          ref: { kind: "pattern", slug: "abstract-factory", region: "client" },
          caption:
            "From the Abstract Factory example (a dialog with a button and a checkbox in light and dark themes): in the editor the same factory idea builds the toolbar and dialog widgets.",
        },
        {
          title: "Views subscribe to the document",
          description:
            "The page view registers with the document model. From now on the model tells it about every change, and the model does not need to know what kind of view it is.",
          highlight: ["ui", "model", "model-ui"],
          packets: [{ relation: "model-ui", label: "subscribe", reverse: true }],
          ref: { kind: "pattern", slug: "observer", region: "subscribe" },
          caption:
            "From the Observer example (a stock price with a chart, an alert and a logger subscribed): in the editor the subject is the document and the observers are the views.",
        },
      ],
    },
    {
      id: "draw-undo",
      title: "Draw a shape, then undo",
      summary:
        "A drag becomes an AddShape command, which is executed and recorded. The model notifies the views, the renderer walks the tree and draws it, and Undo pops the command and reverses it.",
      steps: [
        {
          title: "The drag becomes a command",
          description:
            "The UI passes the drag to the input handler, which builds an AddShape command: an object holding what to do and how to undo it, so it can be stored.",
          highlight: ["user", "ui", "controller", "user-ui", "ui-controller"],
          packets: [
            { relation: "user-ui", label: "drag" },
            { relation: "ui-controller", label: "AddShape", after: 0 },
          ],
          ref: { kind: "pattern", slug: "command", region: "command" },
          caption:
            "From the Command example (a remote control for a light): in the editor the command is AddShape, with the same execute and undo pair.",
        },
        {
          title: "Command is executed and recorded",
          description:
            "The input handler runs the command, which adds the shape to the document, then pushes it on the history. Only commands that ran are recorded.",
          highlight: ["controller", "model", "history", "controller-model", "controller-history"],
          packets: [
            { relation: "controller-model", label: "execute" },
            { relation: "controller-history", label: "push", after: 0 },
          ],
          ref: { kind: "pattern", slug: "command", region: "execute" },
          caption:
            "From the Command example (a remote control for a light): the remote's button press runs the command and then pushes it on its history, as the input handler does here.",
        },
        {
          title: "Model notifies its views",
          description:
            "The document changed, so the model calls every subscribed view. It sends a notice and nothing more: each view decides what to do about it.",
          highlight: ["model", "ui", "model-ui"],
          packets: [{ relation: "model-ui", label: "changed" }],
          ref: { kind: "pattern", slug: "observer", region: "notify" },
          caption:
            "From the Observer example (a stock price with a chart, an alert and a logger subscribed): the subject calls every observer after a change, here the document calling the views.",
        },
        {
          title: "Renderer walks the tree with a visitor",
          description:
            "The view asks the renderer to draw. The renderer hands a visitor to the tree, and each element calls back the visit method for its own type. A group passes the visitor to its children first and then visits itself, so the element classes never contain drawing code.",
          highlight: ["ui", "renderer", "model", "ui-renderer", "renderer-model"],
          packets: [
            { relation: "ui-renderer", label: "draw" },
            { relation: "renderer-model", label: "accept(visitor)", after: 0 },
            {
              relation: "renderer-model",
              label: "visitCircle / visitGroup",
              reverse: true,
              after: 1,
            },
          ],
          ref: { kind: "pattern", slug: "visitor", region: "groupAccept" },
          caption:
            "From the Visitor example (circles, rectangles and groups with an area calculator and a JSON exporter): in the editor the shapes are the document's elements and the visitor is the renderer.",
        },
        {
          title: "Repeated styles are shared",
          description:
            "Many elements use the same few font and fill styles. The renderer gets each style from a factory that builds one object per distinct combination and hands it out again, while each element keeps its own position.",
          highlight: ["renderer"],
          ref: { kind: "pattern", slug: "flyweight", region: "getTreeType" },
          caption:
            "From the Flyweight example (a forest where trees share tree types): in the editor the shared type is a text or shape style and the per-element data is its position.",
        },
        {
          title: "Undo pops the command and reverses it",
          description:
            "On Undo the input handler pops the last command from the history and calls its undo, which removes the shape again. The history was a stack, so repeated undo walks back through earlier commands.",
          highlight: [
            "user",
            "ui",
            "controller",
            "history",
            "model",
            "user-ui",
            "ui-controller",
            "controller-history",
            "controller-model",
          ],
          packets: [
            { relation: "user-ui", label: "Undo" },
            { relation: "ui-controller", label: "Undo", after: 0 },
            { relation: "controller-history", label: "pop", after: 1 },
            { relation: "controller-history", label: "AddShape", reverse: true, after: 2 },
            { relation: "controller-model", label: "undo", after: 3 },
          ],
          ref: { kind: "pattern", slug: "command", region: "undo" },
          caption:
            "From the Command example (a remote control for a light): the remote pops its last command and calls undo, as the input handler does here.",
        },
        {
          title: "Views redraw",
          description:
            "Undoing changed the document, so the model notifies the views again and the view asks the renderer to redraw without the shape.",
          highlight: ["model", "ui", "renderer", "model-ui", "ui-renderer"],
          packets: [
            { relation: "model-ui", label: "changed" },
            { relation: "ui-renderer", label: "redraw", after: 0 },
          ],
        },
      ],
    },
    {
      id: "duplicate-group",
      title: "Duplicate a group of shapes",
      summary:
        "Duplicate becomes a command on the selected element. A shape and a group look the same to it, and cloning copies the whole subtree so the copy can be restyled alone.",
      steps: [
        {
          title: "Duplicate becomes a command",
          description:
            "The user picks Duplicate. As with drawing, the UI passes the input to the input handler, which turns it into a command on the selected element.",
          highlight: ["user", "ui", "controller", "user-ui", "ui-controller"],
          packets: [
            { relation: "user-ui", label: "Duplicate" },
            { relation: "ui-controller", label: "Duplicate", after: 0 },
          ],
        },
        {
          title: "A shape and a group share one interface",
          description:
            "The selection may be one shape or a whole group of shapes. Both implement the same element interface, so the command does not care which it was given.",
          highlight: ["controller", "model", "controller-model"],
          packets: [{ relation: "controller-model", label: "selected element" }],
          ref: { kind: "pattern", slug: "composite", region: "component" },
          caption:
            "From the Composite example (files and folders with a total size): in the editor the leaf is a shape or text box and the container is a group.",
        },
        {
          title: "The element clones itself",
          description:
            "The command asks the selected element for a copy and adds it to the document. The copy is deep: it gets its own style object, so restyling the copy never changes the original. A group copies its children the same way.",
          highlight: ["controller", "model", "controller-model"],
          packets: [
            { relation: "controller-model", label: "clone()" },
            { relation: "controller-model", label: "copy", reverse: true, after: 0 },
          ],
          ref: { kind: "pattern", slug: "prototype", region: "circleClone" },
          caption:
            "From the Prototype example (shapes with a style, cloned from a registry): in the editor the shapes are document elements and clone() is the duplicate.",
        },
        {
          title: "Views redraw",
          description: "The document changed, so the model notifies the views, which redraw.",
          highlight: ["model", "ui", "renderer", "model-ui", "ui-renderer"],
          packets: [
            { relation: "model-ui", label: "changed" },
            { relation: "ui-renderer", label: "redraw", after: 0 },
          ],
        },
      ],
    },
    {
      id: "type-undo",
      title: "Type text, then undo with a snapshot",
      summary:
        "Before an edit to a text box, the input handler takes a snapshot and stores it on the history. Undo hands the snapshot back and the model restores itself from it.",
      steps: [
        {
          title: "Snapshot before the edit",
          description:
            "On the first key press the input handler asks the document for a snapshot and pushes it on the history. The snapshot is opaque: the history holds it but cannot read what is inside.",
          highlight: [
            "user",
            "ui",
            "controller",
            "model",
            "history",
            "user-ui",
            "ui-controller",
            "controller-model",
            "controller-history",
          ],
          packets: [
            { relation: "user-ui", label: "key press" },
            { relation: "ui-controller", label: "key press", after: 0 },
            { relation: "controller-model", label: "save()", after: 1 },
            { relation: "controller-model", label: "snapshot", reverse: true, after: 2 },
            { relation: "controller-history", label: "push snapshot", after: 3 },
          ],
          ref: { kind: "pattern", slug: "memento", region: "save" },
          caption:
            "From the Memento example (a text editor with a history shelf): in the editor the originator is the document and the shelf is the history.",
        },
        {
          title: "The text is typed",
          description:
            "The input handler applies the edit to the document, which now differs from the snapshot.",
          highlight: ["controller", "model", "controller-model"],
          packets: [{ relation: "controller-model", label: "type text" }],
          ref: { kind: "pattern", slug: "memento", region: "type" },
          caption:
            "From the Memento example (a text editor with a history shelf): the same typing that changes the state the snapshot was taken of.",
        },
        {
          title: "Undo restores the snapshot",
          description:
            "On Undo the input handler pops the snapshot from the history and gives it back to the document, which restores itself and notifies the views. Compare with the first flow: a command's undo reverses an action, while a memento restores saved state. Editors often combine them, with a command keeping a snapshot of what it changed.",
          highlight: [
            "user",
            "ui",
            "controller",
            "history",
            "model",
            "user-ui",
            "ui-controller",
            "controller-history",
            "controller-model",
            "model-ui",
          ],
          packets: [
            { relation: "user-ui", label: "Undo" },
            { relation: "ui-controller", label: "Undo", after: 0 },
            { relation: "controller-history", label: "pop", after: 1 },
            { relation: "controller-history", label: "snapshot", reverse: true, after: 2 },
            { relation: "controller-model", label: "restore(snapshot)", after: 3 },
            { relation: "model-ui", label: "changed", after: 4 },
          ],
          ref: { kind: "pattern", slug: "memento", region: "restore" },
          caption:
            "From the Memento example (a text editor with a history shelf): restore() takes the saved snapshot back into the editor.",
        },
      ],
    },
    {
      id: "formula",
      title: "Enter a formula in a table cell",
      summary:
        "A cell formula is stored as an expression tree. Evaluating the cell interprets the tree against named values, and the view redraws with the result.",
      steps: [
        {
          title: "The cell holds an expression tree",
          description:
            "The user types =x + 2 * 3 into a cell. A parser, not shown here, turns the text into a tree: variables and numbers as leaves, add and multiply as nodes with children. The model keeps that tree as the cell's content.",
          highlight: [
            "user",
            "ui",
            "controller",
            "model",
            "user-ui",
            "ui-controller",
            "controller-model",
          ],
          packets: [
            { relation: "user-ui", label: "=x + 2 * 3" },
            { relation: "ui-controller", label: "formula", after: 0 },
            { relation: "controller-model", label: "set cell", after: 1 },
          ],
          ref: { kind: "pattern", slug: "interpreter", region: "build" },
          caption:
            "From the Interpreter example (the arithmetic expression x + (2 * 3)): the example builds that tree directly in code, as the parser would for the cell.",
        },
        {
          title: "Evaluating interprets the tree",
          description:
            "To show the cell, the model interprets the tree against a context of named values, such as other cells. Each node asks its children and combines the answers, so the cell's value comes from walking the tree.",
          highlight: ["model"],
          ref: { kind: "pattern", slug: "interpreter", region: "add" },
          caption:
            "From the Interpreter example (the arithmetic expression x + (2 * 3) with x set to 5): the add node interprets both children against the context and sums them.",
        },
        {
          title: "The cell redraws with its value",
          description: "The cell's value changed, so the model notifies the views, which redraw.",
          highlight: ["model", "ui", "renderer", "model-ui", "ui-renderer"],
          packets: [
            { relation: "model-ui", label: "changed" },
            { relation: "ui-renderer", label: "redraw", after: 0 },
          ],
        },
      ],
    },
    {
      id: "export",
      title: "Export as Markdown",
      summary:
        "The export host looks the format up among its plugins, walks the document with a visitor, lets the Markdown plugin format the result and writes it to a file.",
      steps: [
        {
          title: "The host finds the exporter by id",
          description:
            "The user picks File > Export > Markdown. The host looks the exporter up by id among the registered plugins; that plugin will get the content to format. The host has no code for any format.",
          highlight: ["user", "ui", "exporters", "user-ui", "ui-exporters"],
          packets: [
            { relation: "user-ui", label: "Export > Markdown" },
            { relation: "ui-exporters", label: "export(markdown)", after: 0 },
          ],
          ref: { kind: "pattern", slug: "plugin", region: "host" },
          caption:
            "From the Plugin example (a host exporting a document as Markdown, HTML or JSON): the host there also only forwards to the exporter registered for the id.",
        },
        {
          title: "A visitor walks the document",
          description:
            "The host walks the element tree with a visitor and gathers what the exporter will format. A new export format reuses this visitor and only adds a plugin; a new visitor is for a new kind of walk over the tree, such as a word count. Neither touches the element classes.",
          highlight: ["exporters", "model", "exporters-model"],
          packets: [
            { relation: "exporters-model", label: "accept(visitor)" },
            { relation: "exporters-model", label: "visit elements", reverse: true, after: 0 },
          ],
          ref: { kind: "pattern", slug: "visitor", region: "jsonExporter" },
          caption:
            "From the Visitor example (circles, rectangles and groups): its visitor collects the shapes as JSON text. Here the visitor gathers the content the Markdown plugin formats.",
        },
        {
          title: "The plugin formats the result",
          description:
            "The host hands the gathered content to the Markdown plugin, which returns the formatted text. Adding an HTML exporter means adding another plugin, not editing the host.",
          highlight: ["exporters", "plugins", "exporters-plugins"],
          packets: [
            { relation: "exporters-plugins", label: "export(doc)" },
            { relation: "exporters-plugins", label: "Markdown text", reverse: true, after: 0 },
          ],
          ref: { kind: "pattern", slug: "plugin", region: "markdownExporter" },
          caption:
            "From the Plugin example (a host exporting a document as Markdown, HTML or JSON): the Markdown exporter there turns a title and body into text, and the editor's plugin would format the gathered content.",
        },
        {
          title: "The host writes the file",
          description: "The host writes the Markdown text to a file chosen by the user.",
          highlight: ["exporters", "file", "exporters-file"],
          packets: [{ relation: "exporters-file", label: "write .md" }],
        },
      ],
    },
  ],
  relatedArchitectures: [
    {
      slug: "mvc",
      why: "The structure used here: a model, views that observe it, and a controller that turns input into commands.",
    },
    {
      slug: "mvu",
      why: "The alternative: one update function over immutable models, so undo means keeping the old models.",
    },
    {
      slug: "microkernel",
      why: "If the editor core were minimal and every feature a plugin, as in many IDEs.",
    },
  ],
  placementNote:
    "Under MVU the commands become messages and undo means keeping previous models, so command and memento mostly disappear. A microkernel design would move most features behind the plugin contract.",
};
