# OSA project website

This repository maintains the public [OSA research project website](https://wangrui2025.github.io/osa/), including its research presentation and supporting localized materials. The cited paper, source figures and project content remain authoritative for scientific claims.

## Documentation and source

| Task | Entry point |
|---|---|
| Repository maintenance | [AGENTS.md](AGENTS.md) |
| Product and interaction goals | [Wish](docs/wish/README.md) |
| Feature design | [Feature Design](docs/design/features/README.md) |
| Visual design | [DESIGN.md](DESIGN.md) |
| Engineering and acceptance | [Development](docs/development.md) |
| Website implementation | [src/](src/) |

## Build locally

```sh
npm ci
npm run build
```

The build includes Astro checks, generated-site standards and Agent Reader validation. Refer to the development guide and the existing GitHub Pages workflow for acceptance and release. Preserve published research facts and distinguish actual results from examples or planned improvements.

This README is a navigation entry point, not a new source of scientific or operational truth.
