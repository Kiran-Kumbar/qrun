"""circuits.py — the 3 quantum circuits QRun can run, and the simulator call.

Pure quantum logic only: no database, no Redis. Easy to read and test alone.
"""
from qiskit import QuantumCircuit
from qiskit.primitives import StatevectorSampler


def coin() -> QuantumCircuit:
    """1 qubit in superposition: a perfect 50/50 quantum coin."""
    qc = QuantumCircuit(1)
    qc.h(0)            # H gate = "spin the coin": qubit is now 0 AND 1
    qc.measure_all()   # look at it -> it lands on 0 or 1
    return qc


def bell() -> QuantumCircuit:
    """2 entangled qubits: they always land the SAME way (00 or 11, never 01/10)."""
    qc = QuantumCircuit(2)
    qc.h(0)            # spin qubit 0
    qc.cx(0, 1)        # CNOT = "link" qubit 1 to qubit 0 (entanglement)
    qc.measure_all()
    return qc


def ghz() -> QuantumCircuit:
    """3 entangled qubits: always 000 or 111."""
    qc = QuantumCircuit(3)
    qc.h(0)
    qc.cx(0, 1)
    qc.cx(0, 2)
    qc.measure_all()
    return qc


CIRCUITS = {"coin": coin, "bell": bell, "ghz": ghz}


def run(name: str, shots: int) -> dict[str, int]:
    """Build the circuit and run it `shots` times on a simulator.

    Returns counts, e.g. {"00": 503, "11": 497}.
    A simulator = a normal computer pretending to be a quantum computer.
    On real hardware (IBM etc.) only this function would change.
    """
    qc = CIRCUITS[name]()
    job = StatevectorSampler().run([qc], shots=shots)
    return job.result()[0].data.meas.get_counts()
