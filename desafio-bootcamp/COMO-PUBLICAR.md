# Desafio Bootcamp: como colocar a inscrição no ar

O app tem duas partes:

| Parte | O que é | Onde fica |
|---|---|---|
| **Página de inscrição** | `index.html` + `atleta.jpg` (o que o atleta vê) | Link público (GitHub Pages ou Netlify) |
| **Planilha** | Google Sheets + o script `apps-script/Codigo.gs` | No seu Google Drive, **privada** |

O atleta preenche a página, e a página envia os dados para o script. O script confere o CPF, bloqueia duplicidade e grava uma linha na planilha. Só você vê a planilha.

---

## Passo 1: criar a planilha (5 minutos)

1. Acesse **sheets.google.com** e crie uma planilha em branco. Dê o nome **Desafio Bootcamp 2026 – Inscrições**.
2. No menu, abra **Extensões → Apps Script**.
3. Apague o que estiver no editor e cole **todo** o conteúdo do arquivo `apps-script/Codigo.gs`.
4. Clique em 💾 **Salvar**.
5. Na barra de cima, escolha a função **`configurar`** e clique em ▶ **Executar**.
   - O Google vai pedir autorização: **Revisar permissões → sua conta → Avançado → Acessar (não seguro) → Permitir**.
   - O aviso de "não seguro" aparece porque o script é seu e não passou por verificação do Google. É normal.
6. Volte à planilha. Agora ela tem as abas **Inscrições** e **Resumo**.

## Passo 2: publicar o script como App da Web

1. No editor do Apps Script, clique em **Implantar → Nova implantação**.
2. Na engrenagem ⚙️, escolha **App da Web**.
3. Preencha assim:
   - **Descrição:** Inscrições Desafio Bootcamp
   - **Executar como:** **Eu** (seu e-mail)
   - **Quem pode acessar:** **Qualquer pessoa**
4. Clique em **Implantar** e **copie o URL do app da Web**. Ele termina em `/exec`.

> "Qualquer pessoa" serve só para o atleta conseguir **enviar** a inscrição. A planilha continua privada: ninguém consegue ler os dados por esse endereço.

## Passo 3: ligar a página à planilha

No `index.html`, perto do começo do bloco `<script>`, cole o endereço entre as aspas:

```js
SCRIPT_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
```

Enquanto esse campo estiver vazio, o app mostra a faixa **MODO DE TESTE** e as inscrições ficam só no aparelho de quem testou.

## Passo 4: circuito e tempos-limite

No `index.html`, logo abaixo do bloco `CONFIG`, ficam:

- **`CIRCUITO`**: as 4 estações, com exercícios e repetições (iguais para todos os níveis).
- **`TEMPO_LIMITE`**: os minutos para cada naipe, faixa etária e nível, na ordem `[Iniciante, Intermediário, Avançado]`.

O app mostra a cada atleta o tempo-limite da sua própria categoria e naipe, e o repete no termo e no comprovante.

---

## O que a planilha registra

**Aba Inscrições** (uma linha por atleta): nº da inscrição (DB-0001…), data/hora, nome, CPF, nascimento, idade no dia do evento, naipe, categoria, nível, **Meta de tempo (min)** (preenchida sozinha), **Tempo realizado (mm:ss)** (você digita no dia, ex.: `12:45`; fica verde se bateu a meta e vermelho se passou), WhatsApp, e-mail, contato de emergência, as 7 respostas do PAR-Q, **Atestado médico** (a célula fica amarela quando é obrigatório), assinatura eletrônica com data/hora, LGPD e navegador.

As colunas **Check-in (dia)**, **Alimento entregue** e **Observações** ficam em branco para você usar no dia do evento.

**Aba Resumo** (atualiza sozinha): total por categoria × naipe, total por nível, quantos concluíram e quantos **bateram a meta de tempo** (por naipe), atestados a conferir e quilos de alimento esperados.

## Regras já embutidas

- **Prazo:** fecha automaticamente em **05/12/2026 às 12h** (horário de Recife), tanto na página quanto na planilha.
- **Duplicidade:** cada CPF só se inscreve uma vez. A checagem acontece logo na 1ª etapa e de novo no envio.
- **Idade:** calculada na data do evento (05/12/2026). Quem estiver fora de 18–59 anos não consegue avançar.
- **PAR-Q:** qualquer "sim" mostra o aviso para procurar orientação médica e levar o atestado no dia.
- **Assinatura:** clique em "Assinar e concluir", registrando nome, data e hora.

## Se precisar alterar o script depois

Depois de editar o `Codigo.gs`, abra **Implantar → Gerenciar implantações → ✏️ Editar → Versão: Nova versão → Implantar**. Assim o endereço `/exec` continua o mesmo.
