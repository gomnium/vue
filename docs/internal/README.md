# Maintaining Gomnium Vue

The [package README](../../README.md) supplies the Vue reference on gomnium.dev. Update it when a component, slot or wire contract changes. Keep repository maintenance notes in this directory.

## Check a public API change

Run `npm ci`, `npm test` and `npm run build` from the repository root. The [contract tests](../../tests/contract.test.ts) exercise real grid response fixtures. The build checks component types and generates the declarations consumed by applications.

Build the sibling Skeleton frontend against the changed package and run its frontend tests. This exercises the application adapter and navigation against the package exports.
