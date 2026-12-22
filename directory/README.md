# LiveDock

Publish the apps you build with Claude to your own private server, and keep Claude connected to them after they go live.

Ask Claude to put an app online and LiveDock runs it on a private server with HTTPS, nightly backups and an address you can share or replace with your own domain. Publishing changes is one more request: LiveDock backs up the data first and keeps the previous version online if the new one doesn't start. Your published apps can also expose tools to Claude, so you can say "add client Novak d.o.o. in my accounting app" from any chat.

## Use it

1. Add the plugin, then connect the **LiveDock** connector and sign in with Google.
2. Add your app's folder to the chat (in Claude Code, open the project), and ask: *"Publish this app with LiveDock."* The first publish creates your server and takes a few minutes.
3. Ask Claude about your apps, or use an app's tools by name.

Permissions, approvals, backups, domains and private access are in the dashboard at [livedock.app](https://livedock.app).

## What's inside

- **Skill `livedock`**: how Claude packs and publishes an app folder, publishes changes, adds tools to an app, and checks on, rolls back and uses your live apps.
- **Connector `livedock`** (remote, `https://livedock.app/mcp`): publishing, your apps, their status and logs, and each app's own tools. Sign-in uses OAuth with your Google account.

## Data

- **What is sent:** when you publish, Claude packs the app folder you chose (leaving out `.git`, `node_modules`, `.env` files and the app's data folders) and uploads it to `livedock.app`, which runs it on your server. LiveDock strips those files again on its side. Your app's local data is uploaded only if you agree on the first publish. Tool calls and their results pass between Claude, `livedock.app` and your published apps.
- **What LiveDock stores:** your Google email, name and picture, your apps' code and data on your server, backups, and an activity log of changes and tool calls. See the [privacy policy](https://livedock.app/privacy) and [terms](https://livedock.app/terms).
- Nothing is stored on your computer by this plugin.

## Support

LiveDock is made by PAL SOFTWARE d.o.o. Questions and problems: [support@livedock.app](mailto:support@livedock.app).
