# Wes Shelton | Portfolio Site

Source for my portfolio site, published with GitHub Pages.

**Live site:** https://wesshelton.com/

The site leads with my benefits and HR systems work. Visitors can pick a view (HRIS and benefits systems, AI enablement, process and IT delivery, benefits operations, or intake and process governance), and the site shows the case studies that fit that audience. The facts don't change between views.

## How the content is labeled

Each example is labeled so it's clear what kind of work it was:

- **Workplace project or program:** work I did in a job, described at the scope I can support.
- **Workplace contribution:** part of a team effort, not something I owned.
- **Experience summary:** recurring work, not a single product.
- **Portfolio example:** independent projects in my other repos. These are not production deployments.

Workplace figures appear only where they're program measures I can stand behind, and each case study includes a short "Scope of this example" note. No employer screenshots, diagrams, or internal materials are included.

## Shared leave tracker demo

`leave-tracker/index.html` is a one-file interactive demo with made-up data: https://wesshelton.com/leave-tracker/. It is a portfolio example, not a system in use anywhere.

## Technical notes

- One static `index.html` with inline CSS and plain JavaScript. No build step. Each page loads Cloudflare Web Analytics, which counts page views without cookies.
- Responsive from phone to desktop width.
- Accessibility: semantic landmarks, visible keyboard focus, labeled controls, and reduced-motion support.

## Run locally

```bash
git clone https://github.com/Automater89/Wes-Shelton.git
cd Wes-Shelton
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Contact

- LinkedIn: https://www.linkedin.com/in/wesshelton/
- Email: wshelton89@gmail.com
- Plymouth, MI
