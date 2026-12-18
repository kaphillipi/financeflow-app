import { Body, Card, Screen, Subtitle } from '../components/ui';

/**
 * RASCUNHO — revisar com um profissional antes do lançamento público.
 * Itens entre [colchetes] precisam ser preenchidos.
 */
const SECTIONS: [string, string][] = [
  [
    'Quem somos',
    'O FinanceFlow é um aplicativo de controle financeiro pessoal oferecido pela KODRYX TECH, inscrita no CNPJ [CNPJ], que é a controladora dos dados pessoais tratados no aplicativo, nos termos da Lei nº 13.709/2018 (LGPD). Contato do encarregado de dados: [e-mail de contato].',
  ],
  [
    'Quais dados coletamos',
    'Dados de cadastro: nome, e-mail e senha (guardada apenas em formato criptografado, irreversível). Dados que você mesma(o) registra: contas, cartões, categorias, lançamentos, faturas e contas a pagar/receber. Dados técnicos mínimos para segurança: endereço IP em registros de acesso. Não acessamos sua conta bancária e não coletamos dados de cartão de crédito reais (número, CVV): os cartões no app são apenas registros informados por você.',
  ],
  [
    'Para que usamos',
    'Exclusivamente para prestar o serviço: mostrar seus saldos, relatórios e lembretes, manter sua conta segura e enviar e-mails necessários (como a redefinição de senha). Não vendemos, alugamos nem compartilhamos seus dados para publicidade.',
  ],
  [
    'Base legal',
    'Execução de contrato (art. 7º, V, da LGPD) para prestar o serviço que você contratou ao criar a conta, e legítimo interesse (art. 7º, IX) para segurança e prevenção a fraudes.',
  ],
  [
    'Com quem compartilhamos',
    'Apenas com fornecedores que operam a infraestrutura do serviço (hospedagem do servidor e do banco de dados e envio de e-mails), que tratam os dados somente conforme nossas instruções: [listar fornecedores, ex.: Railway, Resend].',
  ],
  [
    'Por quanto tempo guardamos',
    'Enquanto sua conta existir. Ao excluir a conta, todos os seus dados são apagados de forma definitiva do banco de dados principal; cópias de segurança são sobrescritas em até [30] dias.',
  ],
  [
    'Seus direitos',
    'Você pode, a qualquer momento e dentro do próprio app: consultar e corrigir seus dados; baixar uma cópia de todos os seus dados (Mais → Baixar meus dados); e excluir sua conta e todos os dados (Mais → Excluir minha conta). Para outros pedidos previstos no art. 18 da LGPD, escreva para [e-mail de contato].',
  ],
  [
    'Segurança',
    'Usamos conexão criptografada (HTTPS), senhas com hash bcrypt, sessões com expiração e proteção contra tentativas repetidas de login. Nenhum sistema é 100% invulnerável; se houver incidente relevante, você será avisada(o) conforme a LGPD.',
  ],
  ['Alterações', 'Se esta política mudar, avisaremos no app ou por e-mail. Última atualização: [data].'],
];

export default function Privacy() {
  return (
    <Screen>
      {SECTIONS.map(([title, text]) => (
        <Card key={title}>
          <Subtitle>{title}</Subtitle>
          <Body>{text}</Body>
        </Card>
      ))}
    </Screen>
  );
}
