# CORTEX Field Desk design revision

The user requested a component-level replacement of the prior purple AI-template appearance. The redesign is deliberately product-led: warm neutral paper, deep forest accents, editorial type, real tool previews, concise content, visible real status, and a collapsible workspace rail. No external design screenshot or artwork is embedded.

## Reference and reuse register

| Reference | Application |
|---|---|
| [21st.dev Prompt Input / With actions](https://21st.dev/@ibelick/components/prompt-input/with-actions), [Prompt Kit source](https://github.com/ibelick/prompt-kit/blob/5a9496635cc0e1bf7679fe2a9e35d9b36b99c08a/components/prompt-kit/prompt-input.tsx) | Adapted auto-growing textarea in prompt-textarea.tsx. Existing CORTEX form state, IME-aware keyboard submission, streaming cancellation, model selection and permissions remain authoritative. No new UI dependencies. MIT notice below. |
| [21st.dev collapsible sidebar](https://21st.dev/@xevrion/components/xevrion-collapsible-sidebar) | Interaction reference: icon rail and expanded labels. Original implementation, not copied source. |
| [21st.dev Efferd Hero 3](https://21st.dev/@efferd/components/hero-3), [Efferd Footer](https://21st.dev/@efferd/components/footer) | Product-preview and link-column reference. Original CORTEX implementation with real app destinations; no paid Efferd block or external artwork copied. |
| [Dribbble Nexa chat workspace](https://dribbble.com/shots/27691368-Nexa-AI-Chat-Page) | Focused writing canvas and quick actions as design inspiration only. No copied assets or exact screen reconstruction. |

## Prompt Kit license

MIT License

Copyright (c) 2025 Julien Thibeaut

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### Landing edition 02 (30 December)
- [21st.dev Navbar with Theme Toggle](https://dev.21st.dev/%40shadcnui-blocks/components/navbar-02) (MIT) and [Header Navbar](https://mcp.21st.dev/%40karthikmudunuri/components/header-02) (MIT) informed the desktop rail, separate theme control and responsive disclosure. The JSX and CSS are original implementations; no gated source copied.
- Cortex Fold is an original scalable faceted monogram (the outer open polygon and nested folded facets stand for a connected study workflow), used both in icon.svg and shared Brand. No third-party logo or stock AI icon.
- Editorial typographic hero, numbered tool index and compact split CTA are project-specific designs, retaining the existing interactive preview and routes.
