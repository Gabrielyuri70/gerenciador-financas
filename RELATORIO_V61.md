# Gestão Financeiro — V61

## Base e preservação
- A V60 foi mantida como base; arquivos e módulos originais permanecem no projeto.
- Os dados pessoais continuam usando a chave localStorage original `financas_pro_max`.
- O ambiente Empresa usa armazenamento separado (`financas_pro_empresa_v61`), sem misturar lançamentos pessoais.
- O backup/importação atua sobre o ambiente ativo; exportações incluem o identificador do ambiente.

## Atualizações V61
- Alternância Pessoal / Empresa no início.
- Dashboard com oito indicadores financeiros e resumo do período.
- Gráfico diário de evolução acumulada do saldo.
- Distribuição de gastos por categoria com barras proporcionais.
- Acesso rápido a Contas a pagar, utilizando o módulo existente de Contas Fixas da V60.
- Seletor de visual Automático, Celular e Computador, com persistência local.
- Cache do PWA atualizado para V61.

## Observações
- O ambiente Empresa começa vazio, isolado do ambiente Pessoal; cadastros e lançamentos da empresa devem ser feitos nele.
- Os indicadores utilizam os lançamentos, dívidas, contas fixas e cartões já existentes no V60.
- `Realizado (pago)` soma as contas fixas do mês marcadas como pagas; os demais lançamentos continuam disponíveis no Extrato.
- Teste com cópia dos dados e exporte backup antes de substituir a versão em uso.
