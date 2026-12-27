using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

namespace ExpenseTrackerAPI.Tests;

[Collection(DatabaseCollection.Name)]
public sealed class MigrationTests(DatabaseFixture fixture)
{
    [Fact]
    public void ModelHasNoPendingMigration()
    {
        using var db = fixture.CreateContext();

        var snapshot = db.GetService<IMigrationsAssembly>().ModelSnapshot!.Model;

        if (snapshot is IMutableModel mutable)
        {
            snapshot = mutable.FinalizeModel();
        }

        snapshot = db.GetService<IModelRuntimeInitializer>().Initialize(snapshot);

        var differences = db.GetService<IMigrationsModelDiffer>().GetDifferences(
            snapshot.GetRelationalModel(),
            db.GetService<IDesignTimeModel>().Model.GetRelationalModel());

        Assert.Empty(differences);
    }
}
