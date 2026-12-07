import { useEffect, useState } from 'react';
import { Check, Copy, Download, FolderTree, GitBranch } from 'lucide-react';
import {
  PROJECT_DELIVERABLES,
  REPO_TREE_TEXT,
  type DeliverableArtifact,
} from '../data/deliverableTemplates';

export function DeliverablesHub() {
  const [selectedId, setSelectedId] = useState<string>('rpi_py');
  const [fileContent, setFileContent] = useState<string>('Carregando conteúdo...');
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);

  const selectedArtifact: DeliverableArtifact =
    PROJECT_DELIVERABLES.find((d) => d.id === selectedId) ?? PROJECT_DELIVERABLES[0];

  useEffect(() => {
    let cancelled = false;
    setFileContent('Carregando entregável...');
    fetch(
      `/api/deliverables/file?path=${encodeURIComponent(selectedArtifact.caminho)}`
    )
      .then((res) => {
        if (!res.ok) throw new Error('Arquivo não disponível');
        return res.json() as Promise<{ path: string; content: string }>;
      })
      .then((data) => {
        if (!cancelled) setFileContent(data.content);
      })
      .catch(() => {
        if (!cancelled) setFileContent('Não foi possível carregar este arquivo.');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedArtifact.caminho]);

  const gitCommands = `git branch -M main
git remote add origin https://github.com/<SEU_USUARIO>/ev-soc-random-forest-lab.git
git push -u origin main`;

  const handleDownloadArtifact = () => {
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedArtifact.caminho.split('/').pop() ?? 'deliverable.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyGit = async () => {
    try {
      await navigator.clipboard.writeText(gitCommands);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1600);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  return (
    <section id="entregaveis" className="space-y-6 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Hub de Entregáveis (7 Artefatos) &amp; Estrutura GitHub / VS Code
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Todos os arquivos do repositório <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">ev-soc-random-forest-lab</code> foram gerados neste workspace e versionados localmente em Git, incluindo inferência Python INT8 para Raspberry Pi e demo HTML standalone.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Repo Tree + GitHub Push Commands */}
        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-3">
              <FolderTree className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Estrutura Gerada no Workspace
            </div>
            <pre className="bg-slate-900 text-slate-200 text-xs font-mono leading-relaxed p-4 rounded-lg overflow-x-auto">
              {REPO_TREE_TEXT}
            </pre>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <GitBranch className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                Migração para seu Repositório GitHub
              </div>
              <button
                type="button"
                onClick={handleCopyGit}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono bg-slate-100 hover:bg-slate-200 text-slate-800 rounded cursor-pointer"
              >
                {copiedCmd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copiar Comandos
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              O commit inicial em Git já foi criado neste projeto. Para enviar ao seu GitHub,
              conecte seu repositório remoto pelo botão GitHub do AI Studio ou execute após
              baixar o projeto:
            </p>
            <pre className="bg-slate-900 text-sky-200 text-xs font-mono p-3.5 rounded-lg overflow-x-auto">
              {gitCommands}
            </pre>
          </div>
        </div>

        {/* Right: 7 Deliverables Selector & File Inspector */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <div className="text-sm font-semibold text-slate-900 mb-3">
              7 Entregáveis do Projeto Final
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PROJECT_DELIVERABLES.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono opacity-80">
                      <span>
                        {item.numero}. {item.categoria}
                      </span>
                    </div>
                    <div className="text-xs font-semibold mt-1 truncate">{item.titulo}</div>
                    <div className="text-[11px] font-mono opacity-75 truncate mt-0.5">
                      {item.caminho}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 space-y-3 bg-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {selectedArtifact.titulo}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{selectedArtifact.descricao}</p>
              </div>
              <button
                type="button"
                onClick={handleDownloadArtifact}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Baixar Arquivo
              </button>
            </div>

            <pre className="bg-slate-900 text-emerald-200 text-xs font-mono leading-relaxed p-4 rounded-lg overflow-x-auto max-h-80">
              {fileContent}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
