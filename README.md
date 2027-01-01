# ioBroker.myzel-displays

Adapter that supplies the Myzel displays with content from ioBroker and manages them. Currently for the M5Stack Tab5. For personal use only, not part of the official ioBroker repository. Released versions including `build/` are published on GitHub at `Beast-Panik/ioBroker.myzel-displays`; ioBroker installs the adapter from there.

Languages: English, with German supported as a second language. The admin pages are available in English and German; the interface on the display itself is German.

## Features

- Pair displays with a code or a key; they find the adapter via mDNS.
- Set up each display in the device manager of the admin (instance `myzel-displays.0`, gear icon on the card of the display), not in the instance settings: home page with fixed places, up to eight tile pages in Material Design, screen schedule and brightness.
- Content for places and tiles: weather, departure boards, sun times, moon, radio and announcements, text, switches, lights (brightness, colour temperature, colour), thermostats, roller shutters, sensor values, news (RSS) and waste collection.
- Every display reports why it last restarted (`info.neustart`, Tab5 firmware 0.14.2); unexpected restarts and interrupted firmware updates also appear in the log.
- Optional floor plan: a tile shows your flat with room temperatures, in any of four rotations; tapping a room opens a card with its devices. A room is highlighted while a sensor reports motion or presence (Tab5 firmware 0.14.1, before that: while a light is on). A green bust at the bottom right of a room shows that a presence sensor detects someone (Tab5 firmware 0.14.0), a yellow lamp next to it that at least one light is on (0.14.1). The menu at the top right of the home page leads there. The plan is entered as JSON in the instance settings and stays in ioBroker. Requires Tab5 firmware 0.13.0.
- Talk between displays (Tab5 firmware 0.16.0): add the content “Talk” on a page of its own, it always fills the whole page. Hold the microphone button and speak; all other displays play it, or only the rooms chosen on the floor plan. A room can be chosen if a display has the same name as the room. Only one display talks at a time, for one minute at most. The sound goes encrypted through the adapter on your network and is not stored. The microphone can only be switched on by holding the button, never from ioBroker. At night (outside the screen schedule, without one from 22:00 to 7:00) it is quieter.
- Myzel Echo (M5Stack ATOM Echo): a small talk device without a screen. Hold the button and speak to all displays; it plays what the others say, is quieter at night like the displays, and cannot talk while the displays are locked. LED: red = microphone on, green = someone is talking, yellow = not possible right now, white = firmware update, flashing blue = no connection, flashing purple = Wi-Fi setup. Give it the name of its room on its card. Pair it with the key: enter Wi-Fi and key on its setup page.
- Thermostat tiles can be controlled with − and + buttons or with a slider.
- The sun on the home page shows sunrise and sunset, an elevation curve over 24 hours or a 24-hour ring; the moon shows its phase, the coming week, the lunar month, its path across the sky or sun and moon together. The display calculates both for the location of the instance.
- Status window on the Tab5: swipe down from the top edge for the connections (Wi-Fi, ioBroker, time, Bluetooth), swipe up from the bottom edge for the full diagnosis with the history of the last hour. There is no top bar any more; a notice appears at the top only when something is wrong.
- The firmware button on the display card turns orange when an update is ready and shows the installed and the new version.
- Lock mode: lock and release all displays together from ioBroker (`sperre.alle`). Locked displays show a large flashing warning sign and accept nothing but the four-digit code from the instance settings; the correct code releases all displays. The radio is switched off while locked, announcements still play. The screen schedule still applies; outside of it only a touch wakes a locked display. Requires Tab5 firmware 0.12.0.
- Menu button at the top right of the home page (Tab5 firmware 0.18.0) with floor plan, talk and away, depending on what is set up.
- Away in this menu, only if the adapter myzel-app 0.9.7 or later is installed as instance 0: it arms and disarms its alarm (`myzel-app.0.alarm.abwesend`). It starts one minute to leave; the menu button shows a ring with the remaining seconds, and the menu offers to cancel. After that the menu button carries a shield and the display is locked: the values stay visible, but every touch leads to the code entry. The unlock code from the instance settings switches the alarm off and releases all displays, and so does the app. The adapter checks the code, five wrong entries block it for 30 seconds on all displays together. Without a code the displays are not locked and only the app can switch the alarm off. Away can be hidden for each display; such a display is not locked either.
- Copy single tile pages to other displays, save pages as templates and insert templates on any display of the instance.
- Firmware updates over Wi-Fi: the signed firmware comes with the adapter, the display checks the signature itself.
- Sensors of the displays as data points, Bluetooth proxy for sensors nearby.

## Changelog

See `news` in `io-package.json`.

## Development

```bash
npm ci
npm run check
npm run lint
npm run build
```

Publish to GitHub: `dev/adapter-auf-github.sh main myzel-displays` in the root folder of the repository.
