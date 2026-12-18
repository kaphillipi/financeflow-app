import { Body, Card, Screen, Subtitle } from '../components/ui';

/**
 * RASCUNHO — revisar com um profissional antes do lançamento público.
 * Itens entre [colchetes] precisam ser preenchidos.
 */
const SECTIONS: [string, string][] = [
  [
    'O serviço',
    'O FinanceFlow, oferecido pela KODRYX TECH (CNPJ [CNPJ]), é uma ferramenta para você registrar e acompanhar suas finanças pessoais. O app não é banco, não movimenta dinheiro e não faz recomendações de investimento.',
  ],
  [
    'Sua conta',
    'Você é responsável pelas informações que registra e por manter sua senha em sigilo. É preciso ter 18 anos ou mais para criar uma conta.',
  ],
  [
    'Uso permitido',
    'Não é permitido usar o serviço para fins ilícitos, tentar acessar dados de outras pessoas ou prejudicar o funcionamento do sistema.',
  ],
  [
    'Preço',
    'O uso é gratuito nesta versão. Se no futuro houver recursos pagos, eles serão opcionais e informados com antecedência, sem cobrança automática sem o seu consentimento.',
  ],
  [
    'Disponibilidade e responsabilidade',
    'Trabalhamos para manter o serviço disponível e os dados corretos, mas os cálculos dependem do que você registra. As informações do app não substituem extratos oficiais do seu banco.',
  ],
  [
    'Encerramento',
    'Você pode excluir sua conta a qualquer momento pelo próprio app. Podemos suspender contas que violem estes termos.',
  ],
  [
    'Lei e foro',
    'Estes termos seguem a legislação brasileira, incluindo o Código de Defesa do Consumidor. Foro: [cidade/UF], ressalvado o direito do consumidor de escolher o foro do seu domicílio. Última atualização: [data].',
  ],
];

export default function Terms() {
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
