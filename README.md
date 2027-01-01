# Anime Studio IA

Estructura lista para subir directamente a la raíz de tu repositorio de GitHub:

```text
.github/
  workflows/
    build.yml
www/
  index.html
.gitignore
capacitor.config.json
package.json
README.md
```

## Pasos rápidos
1. Sube el contenido de este ZIP a la raíz de tu repo (no dejes una subcarpeta extra si no quieres).
2. Si `npm ci` falla por falta de `package-lock.json`, cambia `npm ci` por `npm install` en `.github/workflows/build.yml`.
3. Ejecuta el workflow en **Actions → Build Anime App** y descarga `anime-app-apk`.
