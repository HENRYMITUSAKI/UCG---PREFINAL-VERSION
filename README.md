# UCG-ESCALA — versão de teste 2.0

Aplicativo de distribuição diária de pacientes da UCG, com cadastro mensal por
alternância 12×36. Esta entrega continua compatível com GitHub Pages.

## Colocar no GitHub

1. Extraia este ZIP. O arquivo `index.html` é a aplicação completa e independente.
2. Substitua o `index.html` do repositório UCG-ESCALA por esse arquivo.
3. Abra o endereço publicado por HTTPS. No primeiro acesso, crie o administrador.
   Não existe senha padrão. Use dados fictícios na avaliação desta versão.
4. Cada navegador tem seu próprio cadastro. Não há sincronização ou cadastro
   central neste protótipo. Teste no mesmo navegador/dispositivo.

O pacote também inclui o código modular, testes e as licenças das dependências.
`index-modular.html` é uma alternativa para desenvolvimento, servida por HTTP(S).

## Primeiro cadastro — somente administrador

1. Abra **Escala mensal** e informe uma data de plantão da turma A para cada turno:
   Diurno e Noturno. A turma B trabalha no dia seguinte à A.
2. Cadastre nome profissional, categoria (técnico ou enfermeiro), turma
   (Diurno A/B ou Noturno A/B) e posto de referência.
3. Registre **apenas as folgas e férias**. Início e fim são inclusivos. O sistema
   calcula os plantões normais nos demais dias conforme a alternância 12×36;
   os dias de descanso entre plantões continuam como descanso.
4. Ajustes de referência usam uma data de vigência e preservam as referências
   anteriores. A alternância atravessa os meses: se A trabalha em 31/01,
   trabalhará em 02/02, passando de ímpar a par. Meses com 30 dias não causam
   troca de paridade. Fevereiro bissexto e virada de ano são considerados.
5. O botão **Extra** abre o lançamento para uma data e turno, inclusive fora
   da turma habitual. **24 horas** inclui diurno e noturno com início na data
   escolhida; o noturno pertence à data de seu início. O extra não muda o ciclo.
   Folgas e férias conflitantes precisam ser corrigidas antes da autorização.
6. Em **Administração**, crie os acessos individuais dos enfermeiros. Desativar
   um acesso remove sua senha de teste e conserva sua identificação no histórico.

O enfermeiro consulta a previsão mensal, mas o cadastro de pessoas, turmas,
referências, folgas, férias e extras prévios é exclusivo do administrador.
O ajuste da presença e da distribuição do plantão continua disponível.

## Preparar a escala diária

1. Confirme **data e turno**. Use **Carregar equipe prevista** para trazer os
   profissionais da turma e os extras, descontadas as folgas e férias.
2. Confirme quem realmente está presente. Ajustes por faltas, entradas e
   remanejamentos continuam na **Equipe diária / Redimensionamento**.
3. Na primeira utilização, limpe os leitos de demonstração em **Regras e dados**,
   depois preencha a ocupação e os cuidados verdadeiros do plantão de teste.
   A demonstração não entra nos relatórios mensais.
4. Confira os postos e as competências dos técnicos. Profissionais novos não
   têm sexo presumido; informe apenas quando necessário à restrição de cuidado.
   O cadastro prévio não pede CPF, telefone, e-mail, documentos ou dados de saúde.
5. Gere a escala, revise e ajuste livremente. Carregar uma nova equipe preserva
   as atribuições de quem continua; os pacientes de quem saiu ficam para revisão.
6. **Registrar plantão** salva o censo do turno. Baixar o PDF ou imprimir pelo
   botão do aplicativo também registra o turno, quando não é demonstração.
   A data/turno possui um único registro vigente; novas revisões o atualizam.

O executor é o usuário conectado. Nome e horário são registrados automaticamente.
Cadastros iguais em nome têm identidades diferentes. Apoios separados continuam
em quadro próprio. A previsão mensal não comprova presença efetiva.

## Impressão, PCR e PDFs

- Impressão diária: uma folha A4 paisagem, com o logo original do Dante,
  enfermeiros, técnicos, extras, apoios, PCR, Fugulin, vagas e observações.
- **Baixar PDF** gera um PDF real, com texto selecionável e logo incorporado.
  A exportação funciona sem baixar bibliotecas pela internet.
- O conteúdo completo é ajustado à folha. Equipes muito extensas e observações
  longas reduzem as letras. Confira a legibilidade antes do uso.
- O quadro PCR vem preenchido com uma síntese dos trechos fotografados do
  **SEC.POP.ASS.029, revisão 006**, páginas 5–9 e 11/13: A — via aérea;
  B — ventilação e oxigenação; C — compressões e monitorização;
  D — acesso, medicações e registro. Não é a reprodução do protocolo integral.
- A referência AHA é a organização de equipes com funções claras e coordenadas.
  A associação das letras ABCD vem do POP do IDPC. O administrador pode atualizar
  a síntese e a identificação da versão após conferência institucional.

## Relatório mensal

Escolha o mês e os turnos em **Relatório mensal**, depois baixe o PDF. O relatório
cabe em uma A4 paisagem com colunas separadas de diurno e noturno.

Por data/turno: técnicos presentes, pacientes ocupados, pacientes por técnico,
soma do Fugulin, Fugulin por técnico e cobertura da classificação. Extras já
estão incluídos no total de técnicos. Enfermeiros e apoios separados não entram
nesse denominador. Escores ausentes não viram zero; a soma parcial fica marcada.
Sem técnicos, a proporção é N/D. Dias sem registro aparecem como S/R.

A razão mensal usa soma dos pacientes observados / soma das presenças de técnicos.
Os totais representam observações de ocupação e presenças por turno; não são
contagens de pessoas únicas. O mês não é reconstruído a partir da previsão.

## Referência de dimensionamento

O Parecer Normativo Cofen 1/2024 é usado como referência informativa por 24 horas:
4 h para cuidados mínimos, 6 h intermediários, 10 h alta dependência,
10 h semi-intensivos e 18 h intensivos. Quando faltam classificações, o painel
informa que a soma é parcial. Não é um cálculo formal completo de quadro de pessoal.

O equilíbrio da carga usa essas horas apenas como preferência complementar.
As regras existentes de proximidade, postos, banhos, acamados, preparos e
competências mantêm prioridade. Indicadores de dimensionamento não bloqueiam
a geração, a edição livre, as distribuições parciais ou a impressão.
A Resolução Cofen 743/2024 revogou a 543/2017; a referência atual adotada é o parecer.

Fontes:
- https://www.cofen.gov.br/resolucao-cofen-no-743-de-12-de-marco-de-2024/
- https://www.cofen.gov.br/wp-content/uploads/2024/03/Parecer-Normativo-1-2024.pdf
- https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/systems-of-care

## Google Drive

O PDF pode ser baixado e enviado manualmente ao Google Drive. O compartilhamento
nativo está disponível quando o navegador suporta arquivos.

O envio direto está implementado, mas precisa de configuração externa:
- OAuth Client ID público autorizado para a origem HTTPS do GitHub Pages.
- API Google Drive habilitada no projeto Google correspondente.
- Autorização da conta Google, com escopo `drive.file`.
- Pasta opcional acessível à aplicação. Uma pasta preexistente pode precisar ser
  autorizada pelo projeto Google; se não for acessível, use a raiz ou envio manual.

Não cadastre client secret, senha Google ou chave privada no app. O token de
acesso é usado somente em memória. O app só informa sucesso após o Drive retornar
um identificador de arquivo. A integração externa não foi validada com uma conta
Google nesta entrega porque o Client ID do hospital ainda não foi fornecido.

## Dados locais e migração

Os perfis e as senhas são para teste local. As senhas usam PBKDF2/SHA-256 com sal
individual (210.000 iterações), sem texto puro. As permissões são verificadas nos
fluxos administrativos. Isso não equivale à proteção de um servidor: os dados
locais podem ser modificados por alguém com acesso ao navegador ou ao dispositivo.

**Não tratar o GitHub Pages como sistema compartilhado de autenticação hospitalar.**
A redução de campos, por si só, não demonstra conformidade com a LGPD. Nomes,
folgas e férias também precisam de controle de acesso e gestão institucional.

O backup diário permanece em Regras e dados. O **backup administrativo completo**
inclui pessoas, referências, exceções, contas de teste (hashes), censo mensal,
auditoria e a distribuição atual. A restauração exige o administrador do arquivo
e confirmação de substituição. Não envie esse backup ao repositório público.

Para produção, substituir persistência e sessão locais por autenticação e
permissões no servidor, banco central e auditoria protegida. Os modelos de
calendário e indicadores estão separados em `management.js`; a interface está
em `features.js` e o PDF em `pdf-export.js` para facilitar a migração.

## Desenvolvimento e verificação

Requer Node.js 20 ou superior. Não há dependências a instalar para os testes.

```sh
npm run build
npm test
```

`build.mjs` reúne módulos, estilos, logo e PDF-lib no `index.html` independente.
O PDF-lib é distribuído sob licença MIT em `vendor/pdf-lib.LICENSE.md`.
Os testes cobrem o motor anterior, calendário 12×36, viradas de mês/ano, folgas,
férias, extras/24h, restrição administrativa, hashes de senha, revisões mensais,
valores ausentes e exportações de uma página A4.
