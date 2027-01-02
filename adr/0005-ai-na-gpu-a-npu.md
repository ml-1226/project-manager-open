# ADR-0005: Lokálny AI model na grafickej karte (Vulkan), NPU, novší Qwen

**Stav:** Vydané (1.3.1 – GPU cez Vulkan; NPU sa nerealizuje)
**Dátum:** 2026-12-17
**Rozhoduje:** Martin Lukačin
**Nadväzuje na:** ADR-0002

## Kontext

Martin chce, aby AI model bežal **na GPU, nie na CPU** (číslo jedna), ak sa dá, využiť NPU, a zistiť, či existuje novší Qwen podobnej veľkosti. Jeho PC: Ryzen 7 8845HS, **iGPU Radeon 780M** (zdieľaná pamäť, „4 GB VRAM“ je vyhradená časť), Windows. Rozpočet RAM celej appky s modelom ostáva okolo 2 GB.

## Rozhodnutie

| Téma | Rozhodnutie | Dôvod |
|---|---|---|
| Spúšťač vo Windowse | **llama.cpp `llama-b13417-bin-win-vulkan-x64.zip`** (30,9 MB, SHA-256 `78a22d3f…3d12`) namiesto CPU ZIPu | Vulkan beží na AMD, Intel aj NVIDIA s obyčajným grafickým ovládačom, bez CUDA/ROCm (HIP zostava s názvom `win-hip-radeon-x64` pre b13417 neexistuje; či by 780M bežala cez HIP, sa nezisťovalo). Jeden ZIP obsahuje `ggml-vulkan.dll` **aj** všetky CPU backendy – bez Vulkan zariadenia (stará grafika, RDP, VM) beží ten istý spúšťač na procesore |
| Výber zariadenia | Nastavenia → AI → „Kde sa model počíta“: **Automaticky** (predvolené) alebo **Iba procesor** | Pred štartom `llama-server --list-devices`; najväčšia grafika s Vulkanom dostane celý model (`--device VulkanN -ngl all`, ak je voľnej pamäte aspoň súbor + 700 MB, inak `-ngl auto` = čiastočné odľahčenie) |
| Záloha | Štart na GPU zlyhá (chyba, 120 s bez odpovede) alebo požiadavka na GPU spadne (HTTP 5xx, spojenie) → **tá istá otázka sa zopakuje na procesore** (`--device none`), dôvod sa ukáže v nastaveniach a GPU sa už neskúša, kým používateľ nezmení nastavenie | appka nesmie zostať bez AI kvôli ovládaču grafiky |
| KV cache | GPU: predvolené f16 a `-fa auto`; CPU: ako doteraz (`--no-repack -fa on -ctk q8_0 -ctv q8_0`) | kvantizovaná KV cache s Vulkan flash attention na AMD nie je overená; f16 stojí navyše asi 0,2 GB zdieľanej pamäte |
| Model | **ostáva Qwen3-1.7B Q4_K_M** | pozri meranie nižšie |
| NPU | **nepoužije sa** | pozri nižšie |
| Linux | Vulkan zostava `ubuntu-vulkan-x64` (od 1.8.1; Steam Deck, AMD), bez Vulkanu beží na CPU | Martin používa Windows; Vulkan zostava pre Linux sa dá doplniť rovnakým spôsobom |
| Skript → bloky | nové tlačidlo **🤖 Ukáž ako bloky (AI)** pri skriptoch, ktoré nie sú z blokov | pozri nižšie |

## NPU (XDNA v Ryzen 7 8845HS)

- llama.cpp nemá backend pre AMD XDNA NPU.
- Oficiálna cesta AMD (Ryzen AI Software, ONNX Runtime GenAI, „NPU-only“ / „Hybrid“ modely) podľa dokumentácie AMD podporuje LLM **iba na Ryzen AI 300 (Strix / Krackan)**. Tabuľka AMD pre „Ryzen AI 7000/8000“ (Phoenix, Hawk Point = 8845HS): NPU-only ✗, Hybrid ✗, **iba GPU/CPU**; stránka Hybrid OGA výslovne uvádza, že Phoenix a Hawk nie sú podporené. Zdroje: ryzenai.docs.amd.com (LLM Deployment Overview, OnnxRuntime GenAI Flow), skontrolované 2026-12-17.
- Navyše by to bol celý druhý runtime (ONNX Runtime + AMD ovládače a MSI), model v inom formáte a licencie AMD, ktoré sa tu nezisťovali.
- **Záver:** NPU na tomto PC pre LLM nie je dostupné; nestojí za to kvôli nemu meniť architektúru. Ak by Martin raz kúpil Ryzen AI 300, vrátiť sa k tomu.

## Novší Qwen – meranie

Qwen3.5-2B (Apache-2.0, 2 mld parametrov, hybridná architektúra Gated DeltaNet + attention, 262 k kontext, v predvolenom režime bez „thinking“). Súbor `unsloth/Qwen3.5-2B-GGUF` Q4_K_M = **1,28 GB** (Qwen3-1.7B: 1,11 GB), SHA-256 `aaf42c8b…9223`. Zoznam 201 jazykov v karte modelu **slovenčinu nemenuje** (Qwen3 ju v zozname má).

`node scripts/ai-bench.mjs` (nový skript, skutočné prompty appky, `llama-server` b13417 Vulkan zostava na CPU vetve, 4 vlákna, kontajner bez GPU – **rýchlosti nie sú rýchlosti Windows PC**):

| | Qwen3-1.7B Q4_K_M | Qwen3.5-2B Q4_K_M |
|---|---|---|
| Platné bloky zo 7 zadaní (5 viet + 2 skripty) | 7/7 | 7/7 |
| Zhoda s očakávanými blokmi | 85 % | 88 % |
| z toho „skript → bloky“ (2 skripty) | 100 % / 75 % | 100 % / 100 % (ale 268–304 vs 92–129 tokenov, asi 2× pomalšie) |
| Vysvetlenie chyby po slovensky (2 prípady) | stručné, vecne správne | **jazykové chyby a nesprávna príčina** („dva riadky s rovnakým názvom“ pri `KeyError`), dlhšie |
| RSS spúšťača po meraní (CPU) | 1 448 MB | 1 590 MB |
| Rýchlosť generovania (CPU) | 12,4 tok/s | 13,8 tok/s |
| Priemer na odpoveď | 10,6 s | 12,6 s |

Vzorka je malá (9 prípadov) a ide o jednu autorovu sadu; zlepšenie pri blokoch je v rámci šumu a vysvetlenie chýb, čo appka používa najčastejšie, je zreteľne horšie. **Model sa nemení.** Pin pre Qwen3.5-2B (revízia `f6d5376b…`) je tu zaznamenaný, ak by sa to raz oplatilo znova skúsiť (väčší model, napr. 4B, už rozpočet 2 GB nezmestí).

## Skript → bloky

Používateľ pridá vlastný `.py`; v karte skriptu (panel Kód) je tlačidlo **🤖 Ukáž ako bloky (AI)**. Model dostane prvých 1 800 znakov kódu ako **dáta** (rovnaký systémový prompt, rovnaký zoznam blokov, rovnaká schéma a **rovnaký prísny validátor** ako pri „skript z vety“: len existujúce bloky, žiadny kód, vzorce ani cesty z modelu) a odpoveď otvorí v Staviteli ako **neuložený návrh**. Pôvodný skript sa nemení. Je to hrubý náčrt hlavného toku (čítanie, spracovanie, uloženie), nie preklad: čo sa blokmi vyjadriť nedá, vypadne. Meranie vyššie (2 skripty): správne bloky čítania a zápisu, filter a zoradenie pri jednoduchých skriptoch; na dlhé skripty sa nedá spoliehať (kontext 3 072 tokenov).

## Čo je overené a čo nie

| Vec | Stav |
|---|---|
| Pin Windows Vulkan ZIPu (URL, veľkosť, SHA-256) | stiahnuté z GitHub Releases z kontajnera, súčet vypočítaný lokálne |
| Výber GPU / záloha / rýchlosť (Rust) | 6 `cargo test ai::` prešlo s falošným `llama-server` (GPU vybraná a jej príznaky, pád požiadavky → CPU, štart zlyhá → CPU, zmena nastavenia, štatistika tok/s) |
| Skutočný model cez Vulkan zostavu **bez GPU** | `llama-server` b13417 Linux Vulkan zostava s Qwen3-1.7B na CPU vetve (`--device none`) funguje (meranie vyššie); `--list-devices` vráti „(none)“ |
| **Skutočná GPU (Radeon 780M, Vulkan)** | **NEOVERENÉ** – kontajner nemá GPU (lavapipe sa v llama.cpp nepočíta ako zariadenie). Neznáme: či `--list-devices` v appke vráti `Vulkan0: AMD Radeon(TM) 780M Graphics (… MiB, … MiB free)` a či parser formát prečíta, rýchlosť (tok/s), spotreba zdieľanej pamäte, správanie flash attention na RDNA3, doba prvého štartu (kompilácia shaderov) |
| Windows | rozbalenie ZIPu, `llama-server.exe` + DLL (`llama-server-impl.dll`), Vulkan ovládač AMD – nespustené |
| Rozpočet RAM na iGPU | nemerané: váhy sú v zdieľanej pamäti (RAM), takže „VRAM“ nezlacňuje celkový rozpočet 2 GB |

Ak Radeon 780M nenájde, dá sa to zistiť v Nastaveniach → AI → riadok „Výpočet“ (po ťuknutí na „Vyskúšať“ ukáže zariadenie a tok/s). Zoznam zariadení vypíše `llama-server.exe --list-devices` spustený z priečinka `%LOCALAPPDATA%\sk.lukacin.projectmanager\ai\runtime`.
