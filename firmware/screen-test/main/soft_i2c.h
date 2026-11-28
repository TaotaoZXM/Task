#pragma once
#include <stdbool.h>
#include <stdint.h>

/* 软件 I2C：两根线开漏 + 内部上拉，约 50 kHz，没有外部上拉也能工作。 */
void si2c_attach(int sda, int scl);
void si2c_detach(void);
bool si2c_idle_high(void);
int si2c_level_sda(void);
int si2c_level_scl(void);
int si2c_recover(void);                     /* 0=总线正常 1=SDA 仍被拉低 2=SCL 被拉低 */
void si2c_start(void);
void si2c_stop(void);
bool si2c_wbyte(uint8_t b);                 /* true = 收到 ACK */
uint8_t si2c_rbyte(bool ack);
bool si2c_probe(uint8_t addr7, bool read);  /* 只发地址；read 时再读 1 字节后 NACK */
bool si2c_read_reg(uint8_t addr7, uint8_t reg, uint8_t *buf, int n);  /* 写寄存器，重复起始，读 n 字节 */
bool si2c_read_plain(uint8_t addr7, uint8_t *buf, int n);             /* 不写寄存器，直接读 n 字节 */
