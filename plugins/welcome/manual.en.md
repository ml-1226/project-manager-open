# First-launch guide

On the **first start** a short guide opens (4 steps, each can be skipped). Nothing in it is mandatory.

| Step | What it does |
|---|---|
| 💾 **Data** | shows the folder where the data is saved and whether it is synchronised (OneDrive, Dropbox …). **Choose another folder** only switches – nothing is copied or overwritten. A folder with data from another PC opens at once (“The folder already holds N projects”). |
| 🎨 **Look** | language, light / dark / automatic mode, colour theme and layout. Every change shows at once in the program behind the window and is saved. |
| 📁 **First project** | name (only if you want a project), client, first task and its due date. Without a name the step is skipped. **Or start from a study template…** opens the template picker. |
| 🎉 **Done** | reminds you of Ctrl+K, `?` (shortcuts) and Settings; **Short tour** opens the original welcome cards. |

- **Again:** Ctrl+K → *Initial setup*.
- After the first start the guide does not open by itself again (not after an update either – that is *What's new*). On a second PC with an empty folder it opens: choose the OneDrive folder there and your data is at hand.
- If you switch the module off (Settings → Modules), the original short tour is shown on the first start.

## For module authors
The manifest key `firstRun: "window-name"` (a name from `overlays`) replaces the first tour with your own guide. It opens once, on the first start without saved settings.
