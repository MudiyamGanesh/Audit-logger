const { createUserClient, getServiceRoleClient, getAnonClient } = require('../../src/config/supabase');

describe('Config: Supabase Client Factory', () => {
  it('throws an error if createUserClient is called without a JWT token', () => {
    expect(() => {
      createUserClient('');
    }).toThrow(/User JWT token is required/);

    expect(() => {
      createUserClient(null);
    }).toThrow(/User JWT token is required/);
  });

  it('creates a user-scoped Supabase client with Bearer authorization header', () => {
    const dummyJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTEyMzQtMTIzNC0xMjM0NTY3ODkwMTIiLCJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.signature';
    const client = createUserClient(dummyJwt);

    expect(client).toBeDefined();
    expect(client.auth).toBeDefined();
  });

  it('provides singleton getServiceRoleClient and getAnonClient instances', () => {
    const serviceClient1 = getServiceRoleClient();
    const serviceClient2 = getServiceRoleClient();
    expect(serviceClient1).toBe(serviceClient2);

    const anonClient1 = getAnonClient();
    const anonClient2 = getAnonClient();
    expect(anonClient1).toBe(anonClient2);
  });
});
