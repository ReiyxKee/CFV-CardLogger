declare module "bcryptjs" {
  export function hash(input: string, saltOrRounds?: string | number): Promise<string>;
  export function compare(input: string, encrypted: string): Promise<boolean>;

  const bcrypt: {
    hash: typeof hash;
    compare: typeof compare;
  };

  export default bcrypt;
}
