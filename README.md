# Radar do Estudante (Não Oficial)

Organizador estudantil independente em formato **PWA (Progressive Web App)** criado para facilitar o acompanhamento de **notas trimestrais**, **distribuição de pontos**, **frequência**, **prazos do Moodle (AVA)** e **tarefas fora do AVA** em um só lugar.

> **Aviso:** Esta é uma ferramenta estudantil independente e **não possui vínculo oficial com o IFMG, SUAP ou Moodle**. Todos os dados ficam salvos exclusivamente no navegador do próprio estudante.

---

## Principais Funcionalidades

- **Visão Geral & Radar de Prioridade:** Mostra aprovação por disciplina, média geral, margem de faltas (limite de 25%), pendências abertas, aula em andamento/próxima aula e quais matérias precisam de mais pontos para bater a meta.
- **Grade Horária Semanal (Integrada ao SUAP):** Carrega automaticamente suas aulas, salas e professores direto do login do SUAP (turmas virtuais), vinculando cada aula ao boletim e destacando em tempo real a aula atual (com barra de progresso) e a próxima do dia — também aceita colagem de códigos do SUAP (`2M12`, `3T34`) e edição manual.
- **Boletim Trimestral & Recuperação:** Calcula automaticamente a nota prevalecente de cada trimestre (comparando a nota regular com a recuperação) e o total acumulado rumo à meta de aprovação.
- **Distribuição de Pontos (Ganhos, Perdidos e Em Jogo):** Dentro do modal **Detalhar**, acompanha cada avaliação parcial (provas, trabalhos, listas), mostrando exatamente quantos pontos você já garantiu, quantos perdeu e quantos ainda estão em jogo — com suporte a importação/colagem do SUAP e edição manual.
- **Importação de Boletim PDF do SUAP:** Permite arrastar o PDF do boletim para extrair disciplinas, notas e frequência geral automaticamente no navegador.
- **Moodle (AVA):** Organiza entregas e prazos pendentes a partir do calendário `.ics` do Moodle ou sincronização configurada.
- **Além do Moodle (Kanban):** Quadro visual (*A Fazer*, *Em Andamento* e *Concluído*) para organizar provas presenciais, trabalhos, seminários e metas de estudo.
- **Modo Escuro e Claro + PWA Offline:** Interface adaptada para computador e celular, instalável na tela inicial e funcional mesmo offline.

---

## Privacidade (100% Local)

- Nenhum dado pessoal, nota ou tarefa é enviado para servidores externos do aplicativo.
- Todas as informações são processadas e armazenadas localmente no navegador (`localStorage`).
- Você pode exportar backup em JSON ou limpar todos os dados a qualquer momento pelo menu de **Configurações**.

---

## Arquivos do Repositório

Para publicar o site no **GitHub Pages**, bastam estes arquivos na raiz do repositório:

| Arquivo | Função |
| :--- | :--- |
| `index.html` | Aplicação completa (interface, estilos, lógica e importador de PDF) |
| `manifest.json` | Configurações do aplicativo instalável (nome, cores e ícones PWA) |
| `sw.js` | Service Worker para cache offline e atualizações automáticas do app |
| `README.md` | Documentação do projeto exibida na página inicial do repositório |

---

## Como Publicar ou Atualizar no GitHub Pages

1. Acesse seu repositório no GitHub.
2. Clique em **Add file** → **Upload files** e envie os arquivos (`index.html`, `manifest.json`, `sw.js` e `README.md`).
3. Clique em **Commit changes** para salvar.
4. No primeiro envio, vá em **Settings** → **Pages**, selecione **Deploy from a branch** → branch `main` (pasta `/root`) e clique em **Save**.
5. Em cerca de 1 minuto o site estará atualizado no endereço do seu GitHub Pages.

---

## Como Instalar no Celular (PWA)

- **Android (Chrome):** Abra o link do site, toque no menu (**⋮**) e escolha **Instalar aplicativo** ou **Adicionar à tela inicial**.
- **iPhone / iPad (Safari):** Abra o link do site, toque no botão **Compartilhar** e escolha **Adicionar à Tela de Início**.
