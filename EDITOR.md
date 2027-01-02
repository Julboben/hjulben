# Trail editor

Open the visual editor from **Trail Editor** on the game's dashboard, or go straight to `editor.html`. Press `?` (or **Keyboard shortcuts** in the **⋯** menu) for every shortcut. The trail file format is in [`TRAIL_FORMAT.md`](./TRAIL_FORMAT.md), and the rules the official career follows are in [`TRAILS_GUIDE.md`](./TRAILS_GUIDE.md).

## Layout

- **Objects** on the left lists the trail's blocks and objects. Press `/` to filter by name. Click a row to find it on the canvas.
- The **toolbar** on the canvas shows settings for the tool you pick. New objects use those settings, which are remembered between sessions. `V` or `Escape` selects, and `H` pans. `Cmd`/`Ctrl` + `P` opens **Quick pick** to search tools, props, materials and actions.
- **Quick pick** shows your five most recent props first until you type. Both Quick pick and the prop picker understand alternative names: try `tree` for pines and palms, `dog` for Coda or `umbrella` for parasols.
- Pick **Measure** (`D`) and drag across a gap or along a slope. The ruler shows the straight-line distance in trail units and bike lengths (tyre to tyre), the angle from horizontal, and the horizontal and vertical distances. Release to keep the measurement on screen. Drag again to replace it or switch tools to clear it. Measuring works on read-only trails and adds no undo step.
- The **inspector** on the right edits the selection. With nothing selected it shows the trail's settings, including the name, finish, fall position and weather.

## Terrain

- Draw terrain blocks and cut caves, entrances, and gaps into them, freehand or, holding `Alt`, as rectangles and, holding `Cmd`/`Ctrl`, as circles; `Shift` snaps to the grid.
- Draw and cut back walls: the Block and Cut tools have a **Layer** picker (Terrain or Back wall), the inspector switches a selected block between layers, and **Fill caves with back walls** closes off the selected block's caves.
- Drag block points and curve handles, switch edges between straight and curved, and double-click an edge to insert a point. Holding `Shift` snaps a point or curve handle to 15° steps and the grid.
- Reshaping only happens on purpose: an edge can only be dragged once its block is selected (before that, a press on it takes the whole block), a point of an unselected block only from its dot, the point or edge a press would grab is highlighted under the pointer, and `Esc` mid-drag puts everything back.
- Scale selected blocks with the handles around them: corners keep the proportions, so a circle stays a circle, sides stretch one way, `Alt` scales from the centre and `Shift` snaps to the grid.
- Pick the base material and a material per block.

## Objects

- Place apples, the start (and the way it faces), props and the finish anywhere. Props can change type and move between the foreground and background layers.
- Place spinning spike hazards and set their radius and spin speed.
- Draw water with the **Water** tool (`W`) by dragging a rectangle. Drag a body by the middle of its surface, resize it with the scale handles, and set its width and depth in the inspector, which says whether it is a rideable ford or deep enough to wipe the rider out. It can be lava instead, which ends the run at any touch and can throw fireballs on a steady beat, and its surface can climb during the run.

## Selecting and moving

- Once selected, a block drags from anywhere inside it. Holding `Shift` keeps a move straight across, up and down or at 45°.
- Snapping works as in Figma: anything dragged lines up with the edges, middles and points of other things in view, and with the grid, once it comes within a few pixels, with a guide showing what it lined up with. Hold `Cmd`/`Ctrl` mid-drag to move freely, and press `N` to turn snapping off or on.
- Box-select picks up whole blocks along with points and objects. `Shift`-click adds or removes one (for example a prop inside a selected block), `Cmd`/`Ctrl` + `A` selects everything, and `Cmd`/`Ctrl` + `D` or `Esc` selects nothing.
- Clicking again where points and objects overlap selects the next one there.
- Copy, cut and paste (`Cmd`/`Ctrl` + `C`, `X`, `V`) work for blocks, apples, props, spikes and water. The copy goes to the system clipboard, so it can be pasted into another trail or tab; it lands under the cursor, or in the middle of the view.
- Group blocks and props with `Cmd`/`Ctrl` + `G`. Double-click to work on one member, then `Esc` to select the whole group again. `Cmd`/`Ctrl` + `Shift` + `G` ungroups or removes the selected member.
- Drag the round handle to rotate a selection, holding `Shift` for 15° steps. `R` and `Shift` + `R` turn it one step in either direction.
- Select two or more things and use **Align → Row** or **Column** in the inspector to line up their anchors halfway between the extremes. With three or more, **Space evenly → Across** or **Down** keeps the outer anchors fixed and spaces the others between them. This spaces anchor points, not the gaps between pictures. A named group moves as one unless you're editing inside it. Each action is one undo step.
- Lock the selection with `L` to avoid moving it by mistake. In **Objects**, lock or hide individual items or whole groups. Hiding something lets you work behind it and doesn't hide it in the game.
- Undo and redo restore the selection, locks and visibility too. Open **Undo history** beside the buttons to jump several steps at once.

## Navigating

- Trackpad: two-finger scrolling pans, and pinching zooms around the pointer.
- Mouse: the wheel pans, `Ctrl`/`Cmd` + wheel zooms, and the middle button or `Space`-drag pans.
- Zoom runs from 10% up to 600%, with a finer snap grid when zoomed in.
- Click or drag on the minimap to move around the trail. `M` hides or shows it.

## Time of day and weather

Set the time of day by the hour, with Morning, Noon, Evening and Night help points, and pick the backdrop. Sun, cloud, fog, rain, snow, ash, lightning, and wind strength and direction can come from a weather preset or be set one by one, with a windsock showing the wind.

## Testing

Playtest in place with `Cmd`/`Ctrl` + `Enter`; add `Shift` to start the bike where the mouse is, without moving the trail's start. The trail is validated as you edit: the **⋯** menu lists what it finds and shows a badge when there are errors or warnings. Click a message about a specific item to select it and see the issue in the inspector.

When you return, **Last ride** shows the path halfway between the wheels, with dots for takeoffs and landings and an orange cross where the bike crashed. Brief hops under 0.2 seconds are left unmarked. Click **Last ride** to hide or show the path. It stays in place as you edit, so you can move a landing to meet it. The next ride replaces it and switching trails clears it. It isn't saved with the trail.

With **Select**, click the route to jump to that moment. If an object or terrain is in the way, press `K` first: **Follow ride** lets you click anywhere on the route or drag the time slider. The orange dot tracks the bike. The bright frame shows what fits on screen, looking ahead in the direction you faced as you rode. Switch between Wide, Phone and Desktop to compare the same moment. The preview uses the game's camera movement without screen shake. Press `Escape` to edit at that spot or `K` to resume following. This doesn't change the trail list thumbnail.

## Drafts and autosave

- **Save draft** (`Cmd`/`Ctrl` + `S`) keeps up to 12 timestamped drafts per trail in the browser. The editor opens the newest draft unless the trail was saved after it.
- The label next to the trail picker shows which version is open (original, published, or a draft) and whether it has edits since. Click it to open **Versions**, where you can open any draft, delete drafts, or revert to the published trail (undoable).
- **Save draft** is greyed out until the trail changes from the open version, and **Publish** until it differs from the published trail.
- Unsaved edits are autosaved in the browser a second after each change, and when the tab is closed, hidden or switched to another trail. Reopening the trail restores them on top of the version they were made to, with one undo step back to that version. The autosave is a single slot per trail, separate from the drafts, and is cleared when you save a draft or publish.

Drafts and autosaves are kept compressed in the browser's IndexedDB, so even very large trails fit. They never overwrite trail files.

## Publishing

**New** (+) and **Duplicate** sit next to the trail picker; **Publish** (`Cmd`/`Ctrl` + `Shift` + `S`) and **Delete** are in the **⋯** menu. Where **Publish** writes depends on how the editor is served:

- Under `npm run dev`, official, bonus and file-based custom trails are written directly to their JSON file, and new trails are created in `trails/custom/`. For an official or bonus trail the menu item reads **Overwrite official file…** or **Overwrite bonus file…** and asks for confirmation first.
- On any other server, official and file-based trails are read-only. **New** and **Duplicate** create custom trails stored in the browser, which then appear under **Custom Trails** in the game. Players can also add trails with **Import trail** in the game's trail menu.

Official trails live in `trails/official/`, bonus trails in `trails/bonus/`, and locally authored trails in `trails/custom/`. Whether a trail is official, bonus or custom comes from its folder, not from anything inside the file.

Publish saves the trail as it was when you started publishing. If you keep editing while it saves, those later changes are autosaved but not published.

Before overwriting an official or bonus file, the confirmation tells you whether the leaderboard, ghosts and best times will carry over. It compares the ride with the published trail, not the last draft. Changes to the shape or material of a front block, the start, finish, apples, spikes or water geometry start fresh records. Renaming a trail or changing its props, back walls, weather or time of day keeps them.

## Import, export and sharing

- **Import / export** in the **⋯** menu imports JSON and exports JSON or a JavaScript module, and warns when validation errors would block an export.
- **Copy share link** in the **⋯** menu copies a link that opens the trail in the game. The whole trail is packed into the link's hash (`index.html#trail=1.<data>`: the trail JSON, deflated and base64url-encoded, see `js/trail-link.js`), so it needs no server and works on any deployment. Opening the link rides the trail straight away and saves it under **Custom Trails** (opening it again reuses that copy). Small trails make links of a few hundred characters, but bigger ones run to several thousand, and the editor warns when a link is too long for a Discord message. Because the hash never reaches the server, chat apps can't show the trail's name or a picture in their link preview.
