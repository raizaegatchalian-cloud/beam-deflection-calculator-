# BeamStudio 3D — Interactive Beam Deflection, Shear & Moment Calculator

A dynamic 3D structural analysis web application for computing beam deflection, slope, shear force diagrams (SFD), and bending moment diagrams (BMD) using **three classical structural engineering methods**:

1. **Double Integration Method** ($EI\,y''(x) = M(x)$)
2. **Moment-Area Method** (partitioned $M/EI$ bending areas, centroids $\bar{x}_i$, and tangential deviations $t$)
3. **Conjugate Beam Method** (real-to-conjugate support transformation, elastic load $w^* = M/EI$, $V^* = \theta$, $M^* = y$)

## Key Features
- **Dynamic 3D WebGL Visualizer (Three.js)**: Real swept 3D cross-sections (I-Beam, Rectangular, Circular/Hollow Tube, T-Beam) deformed along the exact elastic curve with Bending Moment, Deflection, Shear, and Opaline color maps, plus 3D Moment-Area and 3D Conjugate Beam modes.
- **4 Statically Determinate Support Conditions**: Simply Supported, Cantilever (Fixed Left & Fixed Right), and Overhanging (custom pin/roller positions).
- **4 Load Types**: Point Load, Uniformly Distributed Load (UDL), Uniformly Varying Load (UVL), and Applied Concentrated Moment.
- **Flexible Units & Symbolic Mode**: Choose deflection units in `mm`, `cm`, or `m`; enter custom $I$ in `m⁴`, `cm⁴`, `×10⁶ mm⁴`, `mm⁴`, or `in⁴`; or enable **Treat EI as Constant** to express slopes and deflections symbolically in `/EI`.
- **Interactive Diagrams & Step-by-Step Solutions**: Synchronized section-cut inspector across 3D and 2D diagrams, plus KaTeX step-by-step derivations and a 3-method convergence comparison.
- **Built-in Terms & Visual Guide**: Dedicated beginner-friendly guide (`glossary.html`) explaining every support symbol, load arrow, chart, and engineering term.
- **Multi-Provider AI Model Integration (Bring Your Own API Key)**: Connect Google Gemini, OpenAI, Anthropic Claude, OpenRouter, DeepSeek, Groq, or local Ollama for AI-generated derivations, independent cross-check verification, and an interactive Structural Tutor.

## How to Run Locally
- **Option 1 (Instant)**: Double-click `index.html` to open directly in Chrome, Edge, or Firefox (zero build step, zero dependencies).
- **Option 2 (Local Server)**: Double-click `Launch_Beam_Studio.bat` on Windows to start a zero-dependency local server at `http://localhost:8080`.
- **GitHub Pages**: Because `index.html` is at the repository root, you can publish the site live via **Settings → Pages → Deploy from branch (`main` / root)**.

## Scope and Limitations

### Scope (What It Does)
- **Beam Types (Statically Determinate Only):** Simply supported, cantilever (fixed-left and fixed-right), and overhanging beams (custom pin $x_A$ and roller $x_B$ positions).
- **Load Types:** Point loads ($P$), uniformly distributed loads (UDL, $w$), uniformly varying loads (UVL, triangular/trapezoidal $w_1 \to w_2$), and concentrated applied moments ($M_0$), combinable along the span.
- **Analysis Methods:** Double Integration, Moment-Area, and Conjugate Beam, plus 3-method curve overlay and convergence verification.
- **Units & Stiffness:** SI Metric (`m`, `kN`, `GPa`, deflection in `mm`/`cm`/`m`), English / US Customary (`ft`, `kip`/`lb`, `ksi`, deflection in `in`/`ft`), built-in cross-section $I$ calculator (`I-Beam`, `Rect`, `Tube`, `T-Beam`, `Custom I`), and **Constant $EI$ (Symbolic `/EI`)** mode.
- **Outputs:** Support reactions ($R_A, R_B, M_A, M_B$), Shear Force Diagram $V(x)$, Bending Moment Diagram $M(x)$, Slope $\theta(x)$, Deflection $\delta(x)$, method-specific diagrams, interactive 3D model, **Max Deflection** and **Point $x$** step-by-step LaTeX solutions, Terms & Visual Guide (`glossary.html`), and optional Bring-Your-Own-API-Key AI derivation/cross-check/tutoring.

### Limitations (What It Does Not Do)
- **Static Determinacy Only:** Does not analyze statically indeterminate beams (e.g., propped cantilevers, fixed-end beams, or continuous multi-span beams).
- **Euler-Bernoulli Theory Assumptions:** Assumes linear-elastic material, small deflections and small slopes, constant prismatic flexural rigidity ($EI$) along the entire span, neglects transverse shear deformation, and does not automatically add beam self-weight unless entered as a UDL.
- **Loading & Dimensional Scope:** Limited to static, 2D planar transverse loads and in-plane moments (excludes axial loads/buckling, 3D torsion/biaxial bending, thermal loads, support settlement, and dynamic/moving loads).
- **Analysis Only:** Computes reactions, shear, moment, slope, and deflection rather than full building-code stress/design checks.
- **External Libraries & AI:** Full WebGL 3D (`Three.js`) and LaTeX (`KaTeX`) load via CDN when online (with offline 2.5D/plain-text fallbacks); AI features require a user-supplied API key and internet access (or local Ollama).

