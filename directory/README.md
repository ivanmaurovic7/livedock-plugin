# LiveDock

Keep Claude connected to the apps you published with LiveDock.

LiveDock runs the apps you build with Claude on your own private server, with HTTPS, nightly backups and an address you can share or replace with your own domain. This plugin connects Claude to them: list your apps, check status and logs, roll back a bad version, approve requests, and use each app's own tools from any chat, for example "add client Novak d.o.o. in my accounting app".

## Use it

1. Add the plugin, then connect the **LiveDock** connector and sign in with Google.
2. Ask Claude about your apps, or use an app's tools by name.
3. To publish an app from your computer, add the LiveDock desktop extension: download it from [livedock.app](https://livedock.app/download/livedock.mcpb) and double-click it.

Permissions, approvals, backups, domains and private access are in the dashboard at [livedock.app](https://livedock.app).

## What's inside

- **Skill `livedock`**: how Claude checks on, rolls back and uses your live apps, and where publishing happens.
- **Connector `livedock`** (remote, `https://livedock.app/mcp`): your apps, their status and logs, and each app's own tools. Sign-in uses OAuth with your Google account.

## Data

- **What is sent:** tool calls and their results pass between Claude, `livedock.app` and your published apps.
- **What LiveDock stores:** your Google email, name and picture, your apps' code and data on your server, backups, and an activity log of changes and tool calls. See the [privacy policy](https://livedock.app/privacy) and [terms](https://livedock.app/terms).
- Nothing is stored on your computer by this plugin.

## Support

LiveDock is made by PAL SOFTWARE d.o.o. Questions and problems: [support@livedock.app](mailto:support@livedock.app).
