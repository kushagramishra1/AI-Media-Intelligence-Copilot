"""Source-only handover. Exclude credentials, databases, test logs and local dependencies."""
from pathlib import Path
import zipfile
root=Path(__file__).resolve().parents[1]
patterns=['README.md','BUILD_STATUS.md','Media-Intelligence-Suite-Codex.md','START-HERE.md','.env.example','.gitignore','.dockerignore','Dockerfile','compose.yaml','requirements*.txt','app.py','vercel.json','DEPLOYMENT_STATUS.md','.python-version','.vercelignore','apps/web/proxy.ts','apps/web/.env.example','apps/api/.env.example','docs/*.sql','alembic.ini','apps/api/*.py','apps/worker/*.py','apps/web/app/**/*.tsx','apps/web/app/**/*.ts','apps/web/app/*.css','apps/web/.dockerignore','apps/web/Dockerfile','apps/web/*.mjs','apps/web/package*.json','apps/web/openapi.json','apps/web/tsconfig.json','apps/web/*.cjs','docs/*.md','docs/screenshots/*.png','design/references/*.png','samples/*.csv','samples/*.xlsx','migrations/**/*.py','scripts/*.ps1','scripts/*.py','scripts/*.sh','scripts/test','scripts/*.cjs','pytest.ini','tests/*.py']
files=sorted({p for pattern in patterns for p in root.glob(pattern) if p.is_file() and p.name!='debug.png'})
with zipfile.ZipFile(root.parent/'AI-Media-Intelligence-Copilot-Source.zip','w',zipfile.ZIP_DEFLATED) as f:
 for path in files:
  f.write(path,Path('AI-Media-Intelligence-Copilot')/path.relative_to(root))
with zipfile.ZipFile(f.filename) as check:
 assert not check.testzip()
 names=check.namelist()
 assert not any(x.endswith('/.env') or '/data/' in x or 'node_modules' in x for x in names)
 assert any(x.endswith('app/[page]/page.tsx') for x in names)
 print('Verified source archive',len(names),'files')
