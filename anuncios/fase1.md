# Anúncio do beacon da fase 1

A fase 1 recebeu as três contribuições: VM dos autores (`pot14_0001.ptau`), computador local dos autores (`pot14_0002.ptau`) e runner do GitHub Actions (`pot14_0003.ptau`, sha256 `f5294b7a0d5053f4041e7c59e943e7a3abff0b82d8bb2b120407dadcf7ee5412`, commit `7f9a9b2`). Não haverá outra contribuição nesta fase.

**O beacon da fase 1 será o hash do ledger 65928808 da rede principal da Stellar** (`https://horizon.stellar.org/ledgers/65928808`, campo `hash`), aplicado assim:

```bash
snarkjs powersoftau beacon fase1/pot14_0003.ptau fase1/pot14_beacon.ptau <hash do ledger 65928808> 10   --name="Mandacaru claim v3, fase 1, beacon: hash do ledger 65928808 da rede principal Stellar"
snarkjs powersoftau prepare phase2 fase1/pot14_beacon.ptau fase1/pot14_final.ptau
```

(o mesmo que `bash ferramentas/beacon.sh 1 fase1/pot14_0003.ptau 65928808 fase1`).

Na hora em que este anúncio foi escrito (2026-12-10T20:31:51Z), o último ledger fechado segundo o Horizon público era o 65928688, fechado em 2026-12-10T20:31:45Z, com um ledger a cada 5,0 s em média nos últimos 20. O ledger 65928808 fica 120 ledgers à frente, cerca de 10 minutos depois.

O push deste commit dispara um run do Actions em que o próprio runner consulta o Horizon e registra que o ledger 65928808 ainda não fechou (`registros/fase1-anuncio-observado.txt`).
