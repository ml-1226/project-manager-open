## Aktualizácie

Nastavenia → Aplikácia → **Aktualizácie (GitHub)**:

1. Repozitár v tvare `vlastník/názov` (napr. `ml-1226/project-manager-open`).
2. Pri súkromnom repozitári **token** – GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens; Repository access: len tento repozitár; Permissions → Contents: **Read-only**. Token sa uloží do **Správcu poverení Windows** (Linux: Secret Service – GNOME Keyring / KWallet) (nie do priečinka dát v OneDrive).
3. Kontrola automaticky pri štarte a každých 6 hodín, alebo **↻ Skontrolovať teraz**.

Keď je na GitHube novší **Release**, v Nastaveniach je tlačidlo **⬆ Aktualizovať na vX** a vľavo dole malé **⬆ Aktualizácia x.y.z** (aj Ctrl+K → „Aktualizovať aplikáciu“). V okne vidíš poznámky k verzii:

- **Aktualizovať a reštartovať** – stiahne `.exe` (alebo `.zip`), overí SHA-256 (povinné – Release bez súboru `.sha256` sa nenainštaluje), vymení súbory a appku znova spustí. Predošlé exe ostane ako `.bak`. Na **Linuxe** stiahne `Project-Manager-x86_64.AppImage` a prepíše ním spustený AppImage súbor.
- **Neskôr**, **Preskočiť túto verziu**, **GitHub ↗**.
