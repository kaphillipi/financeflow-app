# 💰 FinanceFlow

Controle financeiro pessoal: contas, cartões de crédito com faturas, parcelamentos e contas a pagar/receber.
Versão 1.0 publicada como **site/PWA**. O mesmo código gera os apps de iOS e Android quando for a hora de ir para as lojas.

Um produto **KODRYX TECH**, desenvolvido por Karina Phillipi.

🔗 **No ar:** https://financeflow-app-production-8ce60925.up.railway.app

> Versão anterior (v1, Node + MySQL + JS puro): [kaphillipi/Financeflow](https://github.com/kaphillipi/Financeflow)

---

## Funcionalidades (v1.0)

| Módulo | O que faz |
|---|---|
| Conta de usuário | Cadastro com aceite de termos, login, sessão renovável, recuperação de senha por e-mail, troca de senha |
| LGPD | Exclusão definitiva da conta e de todos os dados; exportação dos dados em JSON |
| Contas | Corrente, poupança, carteira e investimento, com saldo **calculado** a partir dos lançamentos |
| Lançamentos | Receitas e despesas, pendentes ou pagas, parceladas em até 48x sem perder centavos |
| Cartões | Limite usado/disponível, fatura por ciclo (fechamento e vencimento), parcelas em faturas consecutivas, pagamento de fatura |
| Contas a pagar/receber | Vencimentos, contas vencidas, pagamento gera o lançamento automaticamente |
| Início | Saldo total, receitas e despesas do mês (realizado e previsto), despesas por categoria, gráfico de 6 meses, contas a vencer |

## Arquitetura

```
financeflow-app/
├── api/   API REST — Node.js, Express 5, TypeScript, Drizzle ORM, PostgreSQL
│   ├── src/db/schema.ts        modelo de dados
│   ├── src/services/finance.ts regras de negócio (saldo, parcelas, faturas)
│   ├── src/modules/            rotas HTTP (auth, finance, dashboard)
│   ├── drizzle/                migrações SQL versionadas
│   └── tests/                  testes automatizados (Vitest + Supertest)
├── app/   App — Expo (React Native) + Expo Router: web/PWA hoje, iOS/Android depois
│   └── src/app/                uma tela por arquivo
└── Dockerfile                  imagem única: a API entrega também o site
```

### Decisões técnicas

- **Dinheiro em centavos inteiros** (`bigint`). Nada de `float`: R$ 0,10 + R$ 0,20 é sempre R$ 0,30.
- **Saldos calculados, nunca armazenados.** O saldo da conta é *saldo inicial + receitas pagas − despesas pagas − pagamentos de fatura*. Isso elimina a classe de bugs de "saldo dessincronizado" da versão anterior (parcelamento descontava o total, exclusão não estornava).
- **Fatura não é despesa duplicada.** A compra no cartão é a despesa; o pagamento da fatura (`invoice_payment`) só mexe no saldo da conta.
- **Parcelas sem perder centavos.** R$ 100,00 em 3x = 33,34 + 33,33 + 33,33.
- **Ciclo de fatura brasileiro.** Compras a partir do dia do fechamento entram na fatura seguinte; fechamento no dia 31 em fevereiro usa o último dia do mês.
- **Segurança.** Senhas com bcrypt; access token curto (15 min) + refresh token rotativo, guardado só como hash, com detecção de reuso (token roubado derruba todas as sessões); limite de tentativas no login; Helmet; CORS restrito; erros internos nunca vazam para o cliente; cada consulta filtra pelo dono dos dados.
- **Banco embutido para desenvolvimento.** Com `DATABASE_URL=pglite:...` a API roda um PostgreSQL embutido (PGlite): não precisa instalar banco para desenvolver nem para os testes. Em produção, PostgreSQL normal.
- **Um serviço só em produção.** A API serve o site em `/` e a API em `/api`: um endereço, sem CORS.

## Rodando no computador

Pré-requisito: Node.js 20 ou superior.

```bash
npm run install:all          # instala API e app
cp api/.env.example api/.env # no Windows: copy api\.env.example api\.env
npm run dev:api              # API em http://localhost:3333
npm run dev:app              # em outro terminal: app em http://localhost:8081
```

## Testes

```bash
npm test
```

Cobrem cadastro, login, rotação e reuso de refresh token, redefinição de senha, exclusão e exportação de dados, isolamento entre usuários, saldos, parcelamentos, ciclos e pagamento de faturas, contas a pagar e o dashboard.

## Publicação (Railway ou qualquer serviço com Docker)

1. Criar um banco **PostgreSQL** e um serviço a partir deste repositório (o `Dockerfile` da raiz é detectado).
2. Variáveis de ambiente do serviço:
   - `DATABASE_URL` — endereço do PostgreSQL
   - `JWT_SECRET` — segredo forte (gere com `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`)
   - `APP_URL` — endereço público do site (ex.: `https://app.financeflow.com.br`)
   - `CORS_ORIGINS` — o mesmo endereço público
   - `RESEND_API_KEY` e `MAIL_FROM` — envio de e-mails (redefinição de senha)
3. As migrações do banco rodam sozinhas quando a API inicia.

## Próximos passos

- [ ] Identidade visual definitiva (ícone, cores)
- [ ] Revisão jurídica da política de privacidade e dos termos (rascunhos em `app/src/app/privacidade.tsx` e `termos.tsx`)
- [ ] Metas de economia e relatório anual (v1.1)
- [ ] Edição de lançamentos e categorias personalizadas na interface
- [ ] Versão nas lojas: biometria, notificações de vencimento, builds iOS/Android
