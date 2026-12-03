package com.aterrizAR.backend.valoracion

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import java.sql.DriverManager
import java.sql.SQLException

class ValoracionMigrationTest {
    @Test
    fun `la migracion conserva contenido previo y limita una valoracion por compra`() {
        DriverManager.getConnection("jdbc:h2:mem:valoracion_migration;MODE=PostgreSQL").use { connection ->
            connection.createStatement().use { sql ->
                sql.execute("CREATE TABLE compra (id BIGINT PRIMARY KEY)")
                sql.execute("INSERT INTO compra VALUES (1), (2)")
                sql.execute("CREATE TABLE valoracion (id BIGINT PRIMARY KEY, puntaje INTEGER NOT NULL, comentario VARCHAR(255) NOT NULL, paquete_id BIGINT NOT NULL)")
                sql.execute("INSERT INTO valoracion VALUES (1, 8, 'Historica', 10)")
                val migration = requireNotNull(javaClass.getResource("/db/migration/V7__valoracion_por_compra.sql")).readText()
                migration.split(';').filter { it.isNotBlank() }.forEach { sql.execute(it) }
                sql.executeQuery("SELECT comentario, compra_id, fecha FROM valoracion WHERE id = 1").use {
                    it.next()
                    assertEquals("Historica", it.getString("comentario"))
                    assertEquals(null, it.getObject("compra_id"))
                    org.junit.jupiter.api.Assertions.assertNotNull(it.getTimestamp("fecha"))
                }
                sql.execute("INSERT INTO valoracion (id, puntaje, paquete_id, compra_id) VALUES (2, 0, 10, 1), (3, 10, 10, 2)")
                listOf(
                    "INSERT INTO valoracion (id, puntaje, paquete_id, compra_id) VALUES (4, 5, 10, 1)",
                    "INSERT INTO valoracion (id, puntaje, paquete_id, compra_id) VALUES (4, 5, 10, 999)",
                    "INSERT INTO valoracion (id, puntaje, paquete_id) VALUES (4, -1, 10)",
                    "INSERT INTO valoracion (id, puntaje, paquete_id) VALUES (4, 11, 10)",
                    "DELETE FROM compra WHERE id = 1",
                ).forEach { statement -> assertThrows(SQLException::class.java) { sql.execute(statement) } }
                sql.execute("DELETE FROM valoracion WHERE compra_id = 1")
                sql.executeQuery("SELECT COUNT(*) FROM compra").use { it.next(); assertEquals(2, it.getInt(1)) }
            }
        }
    }

    @Test
    fun `la migracion por paquete conserva la valoracion mas reciente de cada comprador y suelta las compras`() {
        DriverManager.getConnection("jdbc:h2:mem:valoracion_por_paquete;MODE=PostgreSQL").use { connection ->
            connection.createStatement().use { sql ->
                // Esquema de valoracion tal como lo deja V7.
                sql.execute("CREATE TABLE compra (id BIGINT PRIMARY KEY)")
                sql.execute("INSERT INTO compra VALUES (1), (2), (3)")
                sql.execute("""CREATE TABLE valoracion (id BIGINT PRIMARY KEY, puntaje INTEGER NOT NULL, comentario VARCHAR(255),
                    paquete_id BIGINT NOT NULL, comprador_id BIGINT NOT NULL, compra_id BIGINT REFERENCES compra(id),
                    fecha TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT uk_valoracion_compra UNIQUE (compra_id))""")
                sql.execute("""INSERT INTO valoracion VALUES
                    (1, 4, 'Vieja', 10, 1, 1, TIMESTAMP WITH TIME ZONE '2026-01-01 10:00:00+00'),
                    (2, 9, 'Nueva', 10, 1, 2, TIMESTAMP WITH TIME ZONE '2026-02-01 10:00:00+00'),
                    (3, 7, 'Historica', 10, 1, NULL, TIMESTAMP WITH TIME ZONE '2025-12-01 10:00:00+00'),
                    (4, 6, 'Empate de fecha', 11, 1, NULL, TIMESTAMP WITH TIME ZONE '2026-03-01 10:00:00+00'),
                    (5, 8, 'Empate con mayor id', 11, 1, 3, TIMESTAMP WITH TIME ZONE '2026-03-01 10:00:00+00'),
                    (6, 2, 'Otro comprador', 10, 2, NULL, TIMESTAMP WITH TIME ZONE '2026-01-15 10:00:00+00')""")

                migrar(sql, "V8__valoracion_por_paquete.sql")

                sql.executeQuery("SELECT * FROM valoracion ORDER BY id").use { rows ->
                    val columnas = (1..rows.metaData.columnCount).map { rows.metaData.getColumnLabel(it).lowercase() }
                    assertEquals(false, "compra_id" in columnas)
                    val ids = buildList { while (rows.next()) add(rows.getLong("id")) }
                    assertEquals(listOf(2L, 5L, 6L), ids)
                }
                assertThrows(SQLException::class.java) {
                    sql.execute("INSERT INTO valoracion (id, puntaje, paquete_id, comprador_id, fecha) VALUES (7, 5, 10, 1, CURRENT_TIMESTAMP)")
                }
                sql.execute("INSERT INTO valoracion (id, puntaje, paquete_id, comprador_id, fecha) VALUES (7, 5, 11, 2, CURRENT_TIMESTAMP)")
                sql.execute("DELETE FROM compra")
            }
        }
    }

    private fun migrar(sql: java.sql.Statement, archivo: String) {
        val migration = requireNotNull(javaClass.getResource("/db/migration/$archivo")).readText()
        migration.split(';').filter { it.isNotBlank() }.forEach { sql.execute(it) }
    }
}
