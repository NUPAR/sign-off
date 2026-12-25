# SIGN-OFF

A first-person 3D horror game for the browser. You are the night engineer in an underground relay station that went dark at 03:07.
Find five vacuum tubes, restart the transmitter and reach the lift. Something heard the last broadcast, and it wants another.

1인칭 3D 공포 게임. 새벽 3시 7분에 정전된 지하 중계소에서 진공관 다섯 개를 찾아 송신기를 켜고 탈출하세요. (한국어 / English)

## Play

**[Play in the browser · 브라우저에서 바로 플레이](https://nupar.github.io/sign-off/)**

Best in Chrome or Edge on a computer with a mouse and keyboard. Headphones recommended.

To run it from a copy of the code, open `index.html`. There is no build step.

| Key | Action |
|---|---|
| W A S D | Move |
| Shift | Run (loud) |
| C | Crouch (quiet) |
| F / right click | Torch (it can see this) |
| E / left click | Interact |
| Space | Hold breath in a locker |
| M | Map |
| Esc | Pause |

Menus also work with the arrow keys, Enter and Esc. The language can be changed at any time, even during a run.

## Notes

- Everything is generated in code when the game loads: textures, models, the monster, sound effects and music. There are no image or audio files. The only assets are the fonts.
- `js/map.js` layout, collision, pathfinding, light baking · `js/world.js` rooms and props · `js/gfx.js` shaders and post-processing
- `js/monster.js` body and animation · `js/ai.js` hunting behaviour and difficulty numbers (`AI.diff`)
- `js/audio.js` sound effects and instruments · `js/music.js` adaptive score · `js/i18n.js` all text, including signs and posters · `js/hud.js` menus, HUD and map · `js/main.js` player, story, game loop
- Uses [three.js](https://threejs.org) r159 (MIT), included in `js/lib`.
- Fonts in `fonts/`: Do Hyeon, IBM Plex Sans KR and Nanum Pen Script, all under the SIL Open Font License. The licence texts are in the same folder.

Made by Lee Jimin · 이지민 제작
