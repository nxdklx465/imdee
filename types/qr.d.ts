declare module "promptpay-qr" {
  export default function payload(
    target: string,
    options: { amount: number },
  ): string;
}
