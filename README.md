# LiveDock

Publish the apps you build with Claude to your own private server, and keep Claude connected to them after they go live.

Ask Claude to put an app online and LiveDock runs it on a private server with HTTPS, nightly backups and an address you can share or replace with your own domain. Publishing changes is one more request: LiveDock backs up the data first and keeps the previous version online if the new one doesn't start. Your published apps can also expose tools to Claude, so you can say "add client Novak d.o.o. in my accounting app" from any chat.

## Install

- **Claude app:** Plugins → Add → Add marketplace → `ivanmaurovic7/livedock-plugin`, then add **LiveDock**.
- **Claude Code:**

  ```
  /plugin install livedock --marketplace ivanmaurovic7/livedock-plugin
  ```

## Use it

1. Add the plugin, then connect the **LiveDock** connector from the plugin's Connectors tab and sign in with Google.
2. In Cowork or Claude Code, ask: *"Publish the app in my Desktop folder my-app with LiveDock."* The first time, a browser window opens so you can confirm the sign-in. The first publish creates your server and takes a few minutes.
3. Manage permissions, approvals, backups, domains and private access in the dashboard at [livedock.app](https://livedock.app).

Publishing reads files on your computer, so it works in Cowork and Claude Code. In chat on the web or phone you can still list your apps, check status and logs, and use your apps' own tools through the connector.

## What's inside

- **Skill `publish-app`**: how Claude publishes an app, publishes changes, adds tools to an app and checks on a live one.
- **Connector `livedock`** (remote, `https://livedock.app/mcp`): your apps, their status and logs, and each app's own tools. Sign-in uses OAuth with your Google account.
- **Connector `livedock-publish`** (runs on your computer with Node.js 18 or newer): finds app folders, reads the files in the folder you choose, packs it and uploads it to LiveDock. Source code is in `server/`.

## Data

- **What is sent:** when you publish, `livedock-publish` packs the chosen app folder (leaving out `.git`, `node_modules`, `.env` files and similar) and uploads it to `https://livedock.app`, which runs it on your server. App data folders are uploaded only when you ask for it on the first publish. The `livedock` connector sends tool calls and their results between Claude, `livedock.app` and your published apps.
- **What is stored on your computer:** a LiveDock sign-in token in `~/.livedock/`. Delete that folder, or disconnect the device in the dashboard, to sign out.
- **What LiveDock stores:** your Google email, name and picture, your apps' code and data on your server, backups, and an activity log of changes and tool calls. See the [privacy policy](https://livedock.app/privacy) and [terms](https://livedock.app/terms).
- Nothing is sent anywhere else. Signing in opens your browser at `livedock.app`.

## Requirements

A Google account. Publishing needs Node.js 18 or newer and the `tar` command, both standard on macOS and most Linux systems. LiveDock Cloud hosting may need approval for new accounts; you can also publish to your own server or DigitalOcean account.

## Support

LiveDock is made by PAL SOFTWARE d.o.o. Questions and problems: [support@livedock.app](mailto:support@livedock.app) or an issue in this repository.
