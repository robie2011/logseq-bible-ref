declare module "*.json" {
  const value: {
    commit: string;
    commitSuffix: string;
  };
  export default value;
}
