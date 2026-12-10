# Anúncio do beacon da fase 2

A fase 2 recebeu as três contribuições: VM dos autores (`claim_0001.zkey`), computador local dos autores (`claim_0002.zkey`) e runner do GitHub Actions (`claim_0003.zkey`, sha256 `f2f6184a391b8e67b68c2a1ddd5f7780f3bcdde382ad21e8de145b3b6225ab30`, commit `8599916`). Não haverá outra contribuição nesta fase.

**O beacon da fase 2 será o hash do ledger 65929084 da rede principal da Stellar** (`https://horizon.stellar.org/ledgers/65929084`, campo `hash`), aplicado assim:

```bash
snarkjs zkey beacon fase2/claim_0003.zkey fase2/claim_final.zkey <hash do ledger 65929084> 10   --name="Mandacaru claim v3, fase 2, beacon: hash do ledger 65929084 da rede principal Stellar"
snarkjs zkey export verificationkey fase2/claim_final.zkey fase2/verification_key.json
```

(o mesmo que `bash ferramentas/beacon.sh 2 fase2/claim_0003.zkey 65929084 fase2`).

Na hora em que este anúncio foi escrito (2026-12-10T20:54:50Z), o último ledger fechado segundo o Horizon público era o 65928964, fechado em 2026-12-10T20:54:45Z, com um ledger a cada 5,0 s em média nos últimos 20. O ledger 65929084 fica 120 ledgers à frente, cerca de 10 minutos depois.

O push deste commit dispara um run do Actions em que o próprio runner consulta o Horizon e registra que o ledger 65929084 ainda não fechou (`registros/fase2-anuncio-observado.txt`).
